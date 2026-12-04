import { audit, query, transaction } from "./db.mjs";
import { id, invalid } from "./manage.mjs";
import { proposedReviewers, validateReviewers, validateWatchers } from "./proposals.mjs";
import { parseProposalFields } from "./proposal-fields.mjs";

export async function proposalTemplates(includeInactive=false) {
  return (await query(`SELECT id,name,title,body,active,reviewer_ids,watcher_ids,review_hours,form_fields,form_version FROM proposal_templates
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
  const name = value(form,"name",120);
  const title = value(form,"title",200,false);
  const body = value(form,"body",12000);
  const active = form.get("active") === "1";
  const fields = parseProposalFields(form.get("template_fields"));
  const rawHours = form.get("review_hours");
  const reviewHours = rawHours === null || rawHours === "" ? null : Number(rawHours);
  if (reviewHours !== null && (typeof rawHours !== "string" || !/^[1-9]\d{0,2}$/.test(rawHours) || reviewHours > 720)) {
    invalid("Hạn xử lý mỗi cấp phải từ 1 đến 720 giờ.");
  }
  await transaction(async client => {
    const reviewers = await validateReviewers(client,null,proposedReviewers(form),{allowEmpty:true});
    const watchers = await validateWatchers(client,null,reviewers,form.getAll("watcher"));
    if (template) {
      const result = await client.query(`UPDATE proposal_templates SET name=$2,title=$3,body=$4,active=$5,
        reviewer_ids=$6,watcher_ids=$7,review_hours=$8,form_fields=COALESCE($9::jsonb,form_fields),
        form_version=form_version+CASE WHEN $9::jsonb IS NOT NULL AND form_fields<>$9::jsonb THEN 1 ELSE 0 END WHERE id=$1`,
        [template,name,title,body,active,reviewers,watchers,reviewHours,fields === null ? null : JSON.stringify(fields)]);
      if (!result.rowCount) invalid("Không tìm thấy mẫu.");
    } else {
      await client.query(`INSERT INTO proposal_templates(name,title,body,active,reviewer_ids,watcher_ids,review_hours,form_fields)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[name,title,body,active,reviewers,watchers,reviewHours,JSON.stringify(fields ?? [])]);
    }
    await audit(client,user.id,template ? "proposal_template_update" : "proposal_template_create");
  });
  return "/to-trinh/mau?saved=1";
}
