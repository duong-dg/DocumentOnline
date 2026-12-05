import { audit, query, transaction } from "./db.mjs";
import { id, invalid } from "./manage.mjs";
import { maxReviewStages, proposedReviewers, validateReviewers, validateWatchers } from "./proposals.mjs";
import { parseProposalFields } from "./proposal-fields.mjs";
import { parseReviewConditions } from "./proposal-conditions.mjs";

export async function proposalTemplates(includeInactive=false) {
  return (await query(`SELECT id,name,title,body,active,reviewer_ids,watcher_ids,review_hours,form_fields,form_version,
    use_department_reviewer,lock_review_route,review_conditions,parallel_count,parallel_mode FROM proposal_templates
    WHERE active OR $1 ORDER BY active DESC,name,id`,[includeInactive])).rows;
}

function value(form,key,max,required=true) {
  const input = form.get(key);
  if (typeof input !== "string" || input.includes("\0")) invalid("Thông tin mẫu không hợp lệ.");
  const clean = input.trim();
  if ((required && !clean) || clean.length > max) invalid("Thông tin mẫu không hợp lệ.");
  return clean;
}

export async function saveProposalTemplate(user,form) {
  if (user.role !== "admin") invalid("Chỉ quản trị viên được quản lý mẫu tờ trình.");
  const raw = form.get("template");
  const template = id(raw);
  if (raw !== null && !template) invalid("Không tìm thấy mẫu.");
  const rawSource = form.get("copy_source");
  const source = id(rawSource);
  if (rawSource !== null && (!source || template)) invalid("Mẫu nguồn không hợp lệ.");
  const name = value(form,"name",120);
  const title = value(form,"title",200,false);
  const body = value(form,"body",12000);
  const active = !source && form.get("active") === "1";
  const departmentReviewer = form.get("use_department_reviewer") === "1";
  const lockRoute = form.get("lock_review_route") === "1";
  const rawParallel = form.get("parallel_count");
  const parallelCount = rawParallel === null ? null : /^[02345678]$/.test(rawParallel) ? Number(rawParallel) : -1;
  const parallelMode = form.get("parallel_mode");
  if (parallelCount === -1 || (parallelMode !== null && !["all","any"].includes(parallelMode))) invalid("Cấu hình duyệt song song không hợp lệ.");
  const fields = parseProposalFields(form.get("template_fields"));
  const rawHours = form.get("review_hours");
  const reviewHours = rawHours === null || rawHours === "" ? null : Number(rawHours);
  if (reviewHours !== null && (typeof rawHours !== "string" || !/^[1-9]\d{0,2}$/.test(rawHours) || reviewHours > 720)) {
    invalid("Hạn xử lý mỗi cấp phải từ 1 đến 720 giờ.");
  }
  await transaction(async client => {
    if (source && !(await client.query("SELECT 1 FROM proposal_templates WHERE id=$1",[source])).rowCount) {
      invalid("Không tìm thấy mẫu nguồn.");
    }
    const previous = template ? (await client.query(
      "SELECT form_fields,review_conditions,parallel_count,parallel_mode FROM proposal_templates WHERE id=$1 FOR UPDATE",[template])).rows[0] : null;
    if (template && !previous) invalid("Không tìm thấy mẫu.");
    if (previous?.review_conditions.length && !form.has("review_conditions")) invalid("Mở lại mẫu để cập nhật điều kiện duyệt.");
    const conditions = parseReviewConditions(form.get("review_conditions"),fields ?? previous?.form_fields ?? []);
    if (conditions.length && !lockRoute) invalid("Bật khóa luồng duyệt để dùng điều kiện.");
    const reviewers = await validateReviewers(client,null,proposedReviewers(form),{allowEmpty:true});
    const groupCount = parallelCount ?? previous?.parallel_count ?? 0;
    const groupMode = parallelMode ?? previous?.parallel_mode ?? "all";
    if (groupCount && (!lockRoute || reviewers.length < groupCount)) invalid("Bật khóa luồng và chọn đủ người duyệt cố định cho cấp song song.");
    const potential = [...reviewers,...conditions.map(rule=>rule.reviewer)];
    if (potential.length + Number(departmentReviewer) > maxReviewStages) invalid("Mỗi mẫu tối đa 8 cấp, tính cả cấp phòng ban và cấp theo điều kiện.");
    if (conditions.length) await validateReviewers(client,null,potential);
    if (lockRoute && !departmentReviewer && !reviewers.length) invalid("Chọn ít nhất một cấp để khóa luồng duyệt.");
    const watchers = await validateWatchers(client,null,potential,form.getAll("watcher"));
    if (template) {
      await client.query(`UPDATE proposal_templates SET name=$2,title=$3,body=$4,active=$5,
        reviewer_ids=$6,watcher_ids=$7,review_hours=$8,form_fields=COALESCE($9::jsonb,form_fields),
        use_department_reviewer=$10,lock_review_route=$11,review_conditions=$12,parallel_count=$13,parallel_mode=$14,
        form_version=form_version+CASE WHEN ($9::jsonb IS NOT NULL AND form_fields<>$9::jsonb)
          OR use_department_reviewer<>$10 OR lock_review_route<>$11 OR review_conditions<>$12 OR parallel_count<>$13 OR parallel_mode<>$14
          OR ((lock_review_route OR $11) AND reviewer_ids<>$6) THEN 1 ELSE 0 END WHERE id=$1`,
        [template,name,title,body,active,reviewers,watchers,reviewHours,fields === null ? null : JSON.stringify(fields),departmentReviewer,lockRoute,JSON.stringify(conditions),groupCount,groupMode]);
    } else {
      await client.query(`INSERT INTO proposal_templates(name,title,body,active,reviewer_ids,watcher_ids,review_hours,form_fields,use_department_reviewer,lock_review_route,review_conditions,parallel_count,parallel_mode)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [name,title,body,active,reviewers,watchers,reviewHours,JSON.stringify(fields ?? []),departmentReviewer,lockRoute,JSON.stringify(conditions),groupCount,groupMode]);
    }
    await audit(client,user.id,template ? "proposal_template_update" : source ? "proposal_template_copy" : "proposal_template_create");
  });
  return "/to-trinh/mau?saved=1";
}
