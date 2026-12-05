import { query, transaction } from "./db.mjs";
import { fileFrom, id, invalid } from "./manage.mjs";
import { manualReminderTitle, reminderAvailable, reminderTitles } from "./proposal-reminders.mjs";
import { readProposalFields, validateProposalFields } from "./proposal-fields.mjs";
import { departmentProposalReviewer } from "./departments.mjs";
import { baseReviewRoute, conditionalRoute } from "./proposal-conditions.mjs";
import { latestSubmission } from "./proposal-history.mjs";
import { validProposalPriority } from "./proposal-priority.mjs";

export const proposalStatuses = { draft:"Nháp", submitted:"Chờ duyệt", approved:"Đã duyệt", returned:"Trả lại", rejected:"Đã từ chối", cancelled:"Đã hủy" };
export const proposalEvents = { created:"Tạo bản nháp", submitted:"Gửi duyệt", approved:"Duyệt", returned:"Trả lại", rejected:"Từ chối", cancelled:"Hủy tờ trình", withdrawn:"Thu hồi",
  delegated:"Bàn giao", reassigned:"Điều phối người duyệt", reminded:"Nhắc duyệt", overdue_reminded:"Nhắc quá hạn" };
const waitingTitle = "Có tờ trình chờ duyệt";
const watcherTitle = "Tờ trình bạn theo dõi";
const commentTitle = "Có trao đổi mới trong tờ trình";
const reviewDecisions = { approve:"approved", return:"returned", reject:"rejected" };
const decisionMessages = {
  approved:"Tờ trình đã được duyệt",
  returned:"Tờ trình được trả lại",
  rejected:"Tờ trình đã bị từ chối"
};
export const maxReviewStages = 8;
export const proposalCode = value => "TT-" + String(value).padStart(6,"0");
export const canCancelProposal = (item,user) => item.author_id === user.id && ["draft","submitted","returned"].includes(item.status);
export const hasProposalApproval = proposal => `EXISTS (SELECT 1 FROM proposal_events WHERE proposal_id=${proposal} AND event='approved')`;

export function proposalSearchId(value) {
  const candidate = value.match(/^(?:tt[-\s]*)?0*(\d{1,18})$/i)?.[1];
  return candidate ? id(candidate) : null;
}

export async function proposalReviewers(user=null) {
  return (await query(`SELECT e.id,concat_ws(' · ',e.display_name,e.username,e.job_title) AS name FROM employees e
    WHERE ($1::bigint IS NULL OR e.id<>$1) AND can_review_proposal(e.id) ORDER BY e.display_name,e.id`,[user?.id ?? null])).rows;
}

export async function proposalWatcherOptions(user=null) {
  return (await query(`SELECT id,concat_ws(' · ',display_name,username,job_title) AS name FROM employees
    WHERE ($1::bigint IS NULL OR id<>$1) AND employee_module_access(id,'proposals') ORDER BY display_name,id`,[user?.id ?? null])).rows;
}

export async function proposalCopySource(author,source,execute=query) {
  const {rows:[proposal]} = await execute(`SELECT id,title,body,template_id,template_name,form_fields,form_values
    FROM proposals WHERE id=$1 AND author_id=$2`,[source,author]);
  return proposal;
}

function field(form, name, limit, required=true) {
  const value = form.get(name);
  if (value === null && !required) return "";
  if (typeof value !== "string") invalid("Kiểm tra nội dung tờ trình.");
  const clean = value.trim();
  if ((required && !clean) || clean.length > limit || clean.includes("\0")) invalid("Kiểm tra nội dung tờ trình.");
  return clean;
}

async function reviewerId(client, candidate, author) {
  const reviewer = id(candidate);
  if (!reviewer || reviewer === author ||
      !(await client.query("SELECT can_review_proposal($1) AS allowed",[reviewer])).rows[0].allowed) {
    invalid("Chọn người khác có quyền duyệt tờ trình.");
  }
  return reviewer;
}

export async function validateReviewers(client,author,candidates,{allowEmpty=false}={}) {
  const ids = candidates.map(id);
  if ((!allowEmpty && !ids.length) || ids.length > maxReviewStages || ids.some(value => !value || value === author) || new Set(ids).size !== ids.length) {
    invalid("Mỗi cấp cần một người duyệt khác nhau, tối đa 8 cấp và khác người lập.");
  }
  const { rowCount } = await client.query("SELECT e.id FROM employees e WHERE e.id=ANY($1::bigint[]) AND can_review_proposal(e.id)",[ids]);
  if (rowCount !== ids.length) invalid("Có người không còn quyền duyệt. Hãy chọn lại.");
  return ids;
}

export function proposedReviewers(form) {
  const candidates = [form.get("reviewer"),form.get("second_reviewer"),...form.getAll("reviewer_next")];
  const last = candidates.findLastIndex(value => value !== null && value !== "");
  return candidates.slice(0,last+1);
}

export async function validateWatchers(client,author,reviewers,candidates) {
  const watchers = [...new Set(candidates.map(id))];
  if (watchers.length > 30 || watchers.some(value => !value || value === author || reviewers.includes(value))) {
    invalid("Chọn tối đa 30 người theo dõi, khác người lập và người duyệt.");
  }
  const eligible = await client.query(`SELECT id FROM employees WHERE id=ANY($1::bigint[])
    AND employee_module_access(id,'proposals')`,[watchers]);
  if (eligible.rowCount !== watchers.length) invalid("Có người theo dõi không còn khả dụng.");
  return watchers;
}

async function saveRouting(client,proposal,author,form,{template,departmentReviewer,lockedReviewers,parallelStart=null,parallelCount=0}={}) {
  const initial = template?.reviewer_ids ?? [];
  const defaults = departmentReviewer ? [departmentReviewer,...initial] : initial;
  const chosen = form.has("reviewer") ? proposedReviewers(form) : defaults;
  const candidates = departmentReviewer ? [departmentReviewer,...chosen.slice(1)] : chosen;
  const reviewers = await validateReviewers(client,author,lockedReviewers ?? candidates);
  const watchers = await validateWatchers(client,author,reviewers,
    form.has("watchers_provided") || form.has("watcher") ? form.getAll("watcher") : template?.watcher_ids ?? []);
  await client.query("DELETE FROM proposal_reviewers WHERE proposal_id=$1",[proposal]);
  await client.query("DELETE FROM proposal_watchers WHERE proposal_id=$1",[proposal]);
  await client.query(`INSERT INTO proposal_reviewers(proposal_id,stage,employee_id)
    SELECT $1,CASE WHEN $3::int IS NULL THEN position ELSE position-LEAST(GREATEST(position-$3,0),$4::int-1) END,employee
    FROM unnest($2::bigint[]) WITH ORDINALITY AS r(employee,position)`,[proposal,reviewers,parallelStart,parallelCount]);
  await client.query("INSERT INTO proposal_watchers(proposal_id,employee_id) SELECT $1,unnest($2::bigint[])",[proposal,watchers]);
}

async function record(client, proposal, actor, event, {note=null, submission, stage=null, delegate=null,previous=null} = {}) {
  const {rows:[recorded]} = await client.query(`INSERT INTO proposal_events(proposal_id,actor_id,event,note,submission_title,submission_body,review_stage,delegate_id,submission_values,submission_priority,previous_reviewer_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
  [proposal,actor,event,note,submission?.title ?? null,submission?.body ?? null,stage,delegate,
    submission ? JSON.stringify(submission.form_values) : null,submission?.priority ?? null,previous]);
  return recorded.id;
}

async function attachment(client, proposal, file) {
  await client.query("INSERT INTO proposal_attachments(proposal_id,file_name,media_type,file_content) VALUES ($1,$2,$3,$4)",[proposal,...file]);
}

async function notify(client,{proposal,recipient,sender,title,body}) {
  await client.query("INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body) VALUES ($1,$2,$3,$4,$5)",
    [proposal,recipient,sender,title,body]);
}

const notifyReviewer = (client,proposal,recipient,sender) => notify(client,{proposal,recipient,sender,title:waitingTitle,
  body:"Mở tờ trình để xem nội dung và xử lý."});

const clearReviewNotice = (client,proposal,recipient) => client.query(
  "UPDATE notifications SET read_at=now() WHERE proposal_id=$1 AND recipient_id=$2 AND title=ANY($3::text[]) AND read_at IS NULL",
  [proposal,recipient,[waitingTitle,...reminderTitles]]);

async function notifyWatchers(client,proposal,sender,body,title=watcherTitle) {
  await client.query("UPDATE notifications SET read_at=now() WHERE proposal_id=$1 AND title=$2 AND read_at IS NULL",[proposal,watcherTitle]);
  await client.query(`INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body)
    SELECT $1,w.employee_id,$2,$3,$4 FROM proposal_watchers w JOIN employees e ON e.id=w.employee_id
    WHERE w.proposal_id=$1 AND employee_module_access(e.id,'proposals')`,[proposal,sender,title,body]);
}

async function delegateReview(client,item,reviewerIds,user,form) {
  const delegate = await reviewerId(client,form.get("delegate"),item.author_id);
  if (reviewerIds.includes(delegate) ||
      (await client.query("SELECT 1 FROM proposal_watchers WHERE proposal_id=$1 AND employee_id=$2",[item.id,delegate])).rowCount) {
    invalid("Người nhận phải nằm ngoài luồng duyệt và danh sách theo dõi hiện tại.");
  }
  const note = field(form,"note",2000);
  await client.query("UPDATE proposal_reviewers SET employee_id=$3 WHERE proposal_id=$1 AND stage=$2",[item.id,item.review_stage,delegate]);
  await client.query(`UPDATE proposals SET review_revision=review_revision+1,updated_at=now(),
    review_reminded_at=NULL,overdue_reminded=false WHERE id=$1`,[item.id]);
  await record(client,item.id,user.id,"delegated",{note,stage:item.review_stage,delegate});
  await clearReviewNotice(client,item.id,user.id);
  await notifyReviewer(client,item.id,delegate,user.id);
  await notify(client,{proposal:item.id,recipient:item.author_id,sender:user.id,title:"Đã bàn giao lượt duyệt",
    body:"Mở tờ trình để xem người duyệt mới và lý do bàn giao."});
  return "/to-trinh?tab=duyet&delegated=1";
}

async function cancelProposal(client,item,user,form) {
  if (!canCancelProposal(item,user)) invalid("Chỉ người lập được hủy tờ trình chưa kết thúc.");
  if (form.get("version") !== item.version) invalid("Tờ trình đã thay đổi. Mở lại hồ sơ trước khi hủy.");
  const note = field(form,"note",2000);
  const {rows:[approval]} = await client.query(`SELECT ${hasProposalApproval("$1")} AS recorded`,[item.id]);
  if (approval.recorded) {
    const {rows:[account]} = await client.query(`SELECT can_cancel_after_approval FROM employees
      WHERE id=$1 AND active AND deleted_at IS NULL AND NOT must_change_password FOR SHARE`,[user.id]);
    if (!account?.can_cancel_after_approval) invalid("Hồ sơ đã có cấp duyệt. Tài khoản cần quyền hủy sau duyệt.");
  }
  await client.query(`UPDATE proposals SET status='cancelled',cancelled_from=status,updated_at=now(),
    review_revision=review_revision+1,review_due_at=NULL,review_reminded_at=NULL,overdue_reminded=false WHERE id=$1`,[item.id]);
  await record(client,item.id,user.id,"cancelled",{note});
  await client.query("UPDATE notifications SET read_at=now() WHERE proposal_id=$1 AND read_at IS NULL",[item.id]);
  if (item.status !== "draft") {
    await client.query(`WITH participants AS (
      SELECT employee_id FROM proposal_reviewers WHERE proposal_id=$1
      UNION SELECT employee_id FROM proposal_watchers WHERE proposal_id=$1
    )
    INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body)
    SELECT $1,e.id,$2,'Tờ trình đã được hủy','Mở hồ sơ để xem lý do hủy.'
    FROM participants p JOIN employees e ON e.id=p.employee_id
    WHERE e.active AND e.deleted_at IS NULL AND NOT e.must_change_password AND can_view_proposal(e.id,$1)`,[item.id,user.id]);
  }
  return "/to-trinh/" + item.id;
}

async function coordinateProposal(client,selected,user,form) {
  if (user.role !== "admin") invalid("Chỉ quản trị viên được điều phối lượt duyệt.");
  const {rows:[item]} = await client.query("SELECT * FROM proposals WHERE id=$1 AND status='submitted' FOR UPDATE",[selected]);
  const previous = id(form.get("previous"));
  if (!item || !previous || String(item.review_revision) !== form.get("revision")) invalid("Hồ sơ đã thay đổi. Tải lại danh sách điều phối.");
  await client.query("SELECT id FROM employees WHERE id=$1 FOR SHARE",[previous]);
  const {rows:[assignment]} = await client.query(`SELECT stage FROM proposal_reviewers WHERE proposal_id=$1 AND employee_id=$2
    AND stage>=$3 AND approved_revision IS DISTINCT FROM $4 AND NOT can_review_proposal(employee_id)`,
  [selected,previous,item.review_stage,item.review_revision]);
  if (!assignment) invalid("Chỉ được thay người duyệt chưa xử lý và hiện không khả dụng.");
  const replacement = await reviewerId(client,form.get("delegate"),item.author_id);
  const reserved = await client.query(`SELECT 1 FROM proposal_reviewers WHERE proposal_id=$1 AND employee_id=$2
    UNION ALL SELECT 1 FROM proposal_watchers WHERE proposal_id=$1 AND employee_id=$2`,[selected,replacement]);
  if (reserved.rowCount || item.review_conditions.some(rule=>rule.reviewer === replacement)) invalid("Người thay thế đã nằm trong luồng hoặc danh sách theo dõi.");
  const note = field(form,"note",2000);
  const conditions = item.review_conditions.map(rule=>rule.reviewer === previous ? {...rule,reviewer:replacement} : rule);
  await client.query("UPDATE proposal_reviewers SET employee_id=$3,approved_revision=NULL WHERE proposal_id=$1 AND employee_id=$2",[selected,previous,replacement]);
  await client.query("UPDATE proposal_reviewers SET approved_revision=$2+1 WHERE proposal_id=$1 AND approved_revision=$2",[selected,item.review_revision]);
  await client.query(`UPDATE proposals SET review_conditions=$2,department_reviewer_id=CASE WHEN department_reviewer_id=$3 THEN $4 ELSE department_reviewer_id END,
    review_revision=review_revision+1,updated_at=clock_timestamp(),
    review_reminded_at=CASE WHEN $5=review_stage THEN NULL ELSE review_reminded_at END,
    overdue_reminded=CASE WHEN $5=review_stage THEN false ELSE overdue_reminded END WHERE id=$1`,
  [selected,JSON.stringify(conditions),previous,replacement,assignment.stage]);
  await record(client,selected,user.id,"reassigned",{note,stage:assignment.stage,delegate:replacement,previous});
  await clearReviewNotice(client,selected,previous);
  if (assignment.stage === item.review_stage) await notifyReviewer(client,selected,replacement,user.id);
  await notify(client,{proposal:selected,recipient:item.author_id,sender:user.id,title:"Đã thay người duyệt tờ trình",body:"Mở tờ trình để xem thay đổi."});
  return "/to-trinh/dieu-phoi?saved=1";
}

export async function changeProposal(user, operation, form) {
  const selected = id(form.get("proposal"));
  if (operation !== "create" && !selected) invalid("Tờ trình không hợp lệ.");
  const editing = operation === "create" || operation === "edit";
  const title = editing ? field(form,"title",200) : null;
  const body = editing ? field(form,"body",12000) : null;
  const priority = editing ? form.get("priority") : null;
  if (priority !== null && !validProposalPriority(priority)) invalid("Mức ưu tiên không hợp lệ.");
  const upload = form.get("file");
  const file = operation === "attach" || (operation === "create" && upload instanceof File && upload.size > 0)
    ? await fileFrom(form,{allowImages:true}) : null;

  return transaction(async client => {
    if (operation === "coordinate") return coordinateProposal(client,selected,user,form);
    if (operation === "create") {
      const rawTemplate = form.get("template");
      const rawSource = form.get("copy_source");
      const sourceId = id(rawSource);
      const source = sourceId && await proposalCopySource(user.id,sourceId,client.query.bind(client));
      if (rawSource !== null && !source) invalid("Không tìm thấy tờ trình của bạn để dùng làm bản sao.");
      if (source?.template_id && rawTemplate !== source.template_id) {
        const {rows:[oldTemplate]} = await client.query("SELECT active FROM proposal_templates WHERE id=$1 FOR SHARE",[source.template_id]);
        if (oldTemplate?.active) invalid("Bản sao phải dùng mẫu đang áp dụng của tờ trình gốc.");
        if (rawTemplate === null) invalid("Mẫu gốc đã ngưng dùng. Chọn một mẫu đang dùng để lưu bản nháp.");
      }
      let template = null;
      let departmentReviewer = null;
      if (rawTemplate !== null) {
        const templateId = id(rawTemplate);
        if (!templateId) invalid("Mẫu tờ trình không hợp lệ.");
        const { rows } = await client.query(`SELECT id,name,reviewer_ids,watcher_ids,review_hours,form_fields,form_version,
          use_department_reviewer,lock_review_route,review_conditions,parallel_count,parallel_mode
          FROM proposal_templates WHERE id=$1 AND active FOR SHARE`,[templateId]);
        template = rows[0];
        if (!template) invalid("Mẫu tờ trình đã ngưng dùng. Chọn mẫu khác hoặc tạo tờ trình trống.");
        if ((template.form_fields.length || template.use_department_reviewer || template.lock_review_route || form.has("template_form_version")) &&
            form.get("template_form_version") !== String(template.form_version)) {
          invalid("Biểu mẫu đã thay đổi. Mở lại mẫu rồi điền thông tin mới nhất.");
        }
        if (template.use_department_reviewer) {
          const selected = await departmentProposalReviewer(client.query.bind(client),user.id);
          if (!selected?.available) invalid("Phòng ban của bạn chưa có người duyệt khả dụng. Liên hệ quản trị viên.");
          if (form.get("department_reviewer_snapshot") !== selected.id) invalid("Người duyệt phòng ban đã thay đổi. Mở lại mẫu trước khi lập tờ trình.");
          departmentReviewer = selected.id;
        }
      }
      const fields = template?.form_fields ?? [];
      const answers = readProposalFields(fields,form);
      const conditions = template?.review_conditions ?? [];
      const locked = template?.lock_review_route ?? false;
      const base = [...(departmentReviewer ? [departmentReviewer] : []),...(template?.reviewer_ids ?? [])];
      const parallelCount = template?.parallel_count ?? 0;
      const parallelStart = parallelCount ? base.length-parallelCount+1 : null;
      if (conditions.some(rule=>base.includes(rule.reviewer))) invalid("Người duyệt phòng ban trùng cấp duyệt theo điều kiện. Liên hệ quản trị viên.");
      const { rows:[created] } = await client.query(`INSERT INTO proposals(author_id,title,body,template_id,template_name,review_hours,
        form_fields,form_values,department_reviewer_id,review_route_locked,review_conditions,copied_from_id,priority,parallel_count,parallel_start,parallel_mode)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,[user.id,title,body,template?.id ?? null,template?.name ?? null,
        template?.review_hours ?? null,JSON.stringify(fields),JSON.stringify(answers),departmentReviewer,locked,JSON.stringify(conditions),sourceId,priority ?? "normal",
        parallelCount,parallelStart,template?.parallel_mode ?? "all"]);
      await saveRouting(client,created.id,user.id,form,{template,departmentReviewer,parallelStart,parallelCount,
        lockedReviewers:locked ? conditionalRoute(base,conditions,answers) : null});
      if (file) await attachment(client,created.id,file);
      await record(client,created.id,user.id,"created");
      return "/to-trinh/" + created.id;
    }

    const { rows:[item] } = await client.query(`SELECT p.*,p.updated_at::text AS version,${reminderAvailable} AS can_remind FROM proposals p
      WHERE p.id=$1 AND can_view_proposal($2,p.id) FOR UPDATE OF p`,[selected,user.id]);
    if (!item) invalid("Không tìm thấy tờ trình.");
    if (operation === "cancel") return cancelProposal(client,item,user,form);
    if (operation === "comment") return addProposalComment(client,item,user,form);
    const { rows:route } = await client.query("SELECT employee_id,stage,approved_revision FROM proposal_reviewers WHERE proposal_id=$1 ORDER BY stage,employee_id",[selected]);
    const reviewerIds = route.map(row => row.employee_id);
    const stageReviewers = route.filter(row=>row.stage === item.review_stage);
    const pending = stageReviewers.filter(row=>row.approved_revision !== item.review_revision).map(row=>row.employee_id);
    const author = item.author_id === user.id;
    const editable = author && ["draft","returned"].includes(item.status);
    if (operation === "remind") {
      if (!author || item.status !== "submitted" || form.get("revision") !== String(item.review_revision) ||
          form.get("stage") !== String(item.review_stage)) {
        invalid("Chỉ người lập được nhắc lượt duyệt hiện tại. Mở lại hồ sơ để cập nhật.");
      }
      if (!item.can_remind) invalid("Lượt duyệt này đã được nhắc trong 24 giờ qua.");
      const {rows:eligible} = await client.query("SELECT id FROM employees WHERE id=ANY($1::bigint[]) AND can_review_proposal(id)",[pending]);
      if (!eligible.length) invalid("Không có người duyệt khả dụng ở cấp này.");
      await client.query("UPDATE proposals SET review_reminded_at=now() WHERE id=$1",[selected]);
      await record(client,selected,user.id,"reminded",{stage:item.review_stage});
      for (const {id:recipient} of eligible) {
        await client.query("UPDATE notifications SET read_at=now() WHERE proposal_id=$1 AND recipient_id=$2 AND title=ANY($3::text[]) AND read_at IS NULL",
          [selected,recipient,reminderTitles]);
        await notify(client,{proposal:selected,recipient,sender:user.id,title:manualReminderTitle,
          body:"Người lập nhắc bạn xem và xử lý tờ trình đang chờ duyệt."});
      }
      return "/to-trinh/" + selected + "?reminded=1";
    }
    const reviewing = Object.hasOwn(reviewDecisions,operation) || operation === "delegate";
    if (reviewing) {
      if (author || !pending.includes(user.id) || item.status !== "submitted" ||
          !(await client.query("SELECT can_review_proposal($1) AS allowed",[user.id])).rows[0].allowed) {
        invalid("Bạn không thể xử lý tờ trình ở trạng thái hiện tại.");
      }
      if (form.get("revision") !== String(item.review_revision)) invalid("Lượt duyệt đã thay đổi. Mở lại hồ sơ mới nhất trước khi xử lý.");
      if (operation === "delegate") {
        if (item.review_route_locked || (item.review_stage === 1 && item.department_reviewer_id)) {
          invalid("Mẫu quy định người duyệt cho cấp này. Không thể bàn giao.");
        }
        return delegateReview(client,item,reviewerIds,user,form);
      }
      const note = field(form,"note",2000,operation !== "approve");
      const decision = reviewDecisions[operation];
      await clearReviewNotice(client,selected,user.id);
      await record(client,selected,user.id,decision,{note:note || null,stage:item.review_stage});
      if (decision === "approved") {
        await client.query("UPDATE proposal_reviewers SET approved_revision=$3 WHERE proposal_id=$1 AND employee_id=$2",
          [selected,user.id,item.review_revision]);
        if (stageReviewers.length > 1 && item.parallel_mode === "all" && pending.length > 1) {
          await client.query("UPDATE proposals SET updated_at=clock_timestamp() WHERE id=$1",[selected]);
          return "/to-trinh/" + selected;
        }
      }
      for (const recipient of pending) if (recipient !== user.id) await clearReviewNotice(client,selected,recipient);
      const nextReviewers = route.filter(row=>row.stage === item.review_stage+1).map(row=>row.employee_id);
      if (decision === "approved" && nextReviewers.length) {
        await validateReviewers(client,item.author_id,nextReviewers);
        await client.query(`UPDATE proposals SET review_stage=review_stage+1,updated_at=now(),
          review_due_at=now()+review_hours*interval '1 hour',review_reminded_at=NULL,overdue_reminded=false WHERE id=$1`,[selected]);
        for (const recipient of nextReviewers) await notifyReviewer(client,selected,recipient,user.id);
        return "/to-trinh/" + selected;
      }
      await client.query("UPDATE proposals SET status=$2,updated_at=now(),review_due_at=NULL WHERE id=$1",[selected,decision]);
      await notify(client,{proposal:selected,recipient:item.author_id,sender:user.id,title:decisionMessages[decision],
        body:"Mở tờ trình để xem kết quả xử lý."});
      await notifyWatchers(client,selected,user.id,decisionMessages[decision]+".",
        decision === "rejected" ? decisionMessages.rejected : watcherTitle);
    } else if (operation === "withdraw") {
      if (!author || item.status !== "submitted") invalid("Chỉ người lập có thể thu hồi tờ trình đang chờ duyệt.");
      if (form.get("revision") !== String(item.review_revision) || form.get("stage") !== String(item.review_stage)) {
        invalid("Lượt duyệt đã thay đổi. Mở lại hồ sơ trước khi thu hồi.");
      }
      await client.query("UPDATE proposals SET status='draft',review_stage=1,updated_at=now(),review_due_at=NULL WHERE id=$1",[selected]);
      for (const recipient of pending) await clearReviewNotice(client,selected,recipient);
      await record(client,selected,user.id,"withdrawn");
    } else {
      if (!editable) invalid("Chỉ được sửa bản nháp hoặc tờ trình bị trả lại.");
      if (operation === "edit") {
        const answers = form.has("custom_fields_present") ? readProposalFields(item.form_fields,form) : item.form_values;
        const base = baseReviewRoute(reviewerIds,item.review_conditions);
        await saveRouting(client,selected,user.id,form,{departmentReviewer:item.department_reviewer_id,
          parallelStart:item.parallel_start,parallelCount:item.parallel_count,
          lockedReviewers:item.review_route_locked ? conditionalRoute(base,item.review_conditions,answers) : null});
        await client.query(`UPDATE proposals SET status='draft',title=$2,body=$3,review_stage=1,updated_at=now(),form_values=$4,
          priority=COALESCE($5,priority) WHERE id=$1`,[selected,title,body,JSON.stringify(answers),priority]);
      } else if (operation === "attach") {
        const { rows:[count] } = await client.query("SELECT count(*)::int AS total FROM proposal_attachments WHERE proposal_id=$1 AND removed_at IS NULL",[selected]);
        if (count.total >= 10) invalid("Mỗi tờ trình tối đa 10 tệp đính kèm.");
        await attachment(client,selected,file);
        await client.query("UPDATE proposals SET status='draft',review_stage=1,updated_at=now() WHERE id=$1",[selected]);
      } else if (operation === "remove-file") {
        const fileId = id(form.get("attachment"));
        if (!fileId) invalid("Không tìm thấy tệp đính kèm.");
        const removed = await client.query(`WITH target AS (
          SELECT a.id,EXISTS (SELECT 1 FROM proposal_submission_attachments s WHERE s.attachment_id=a.id) AS saved
          FROM proposal_attachments a WHERE a.proposal_id=$1 AND a.id=$2 AND a.removed_at IS NULL
        ), archived AS (
          UPDATE proposal_attachments a SET removed_at=now() FROM target WHERE a.id=target.id AND target.saved
        ), discarded AS (
          DELETE FROM proposal_attachments a USING target WHERE a.id=target.id AND NOT target.saved
        )
        SELECT id FROM target`,[selected,fileId]);
        if (!removed.rowCount) invalid("Không tìm thấy tệp đính kèm.");
        await client.query("UPDATE proposals SET status='draft',review_stage=1,updated_at=now() WHERE id=$1",[selected]);
      } else if (operation === "submit") {
        validateProposalFields(item.form_fields,item.form_values);
        const expected = conditionalRoute(baseReviewRoute(reviewerIds,item.review_conditions),item.review_conditions,item.form_values);
        if (expected.length !== reviewerIds.length || expected.some((person,index)=>person!==reviewerIds[index])) {
          invalid("Luồng duyệt theo điều kiện đã thay đổi. Hãy lưu lại bản nháp rồi gửi duyệt.");
        }
        await validateReviewers(client,user.id,reviewerIds);
        await client.query(`UPDATE proposals SET status='submitted',review_stage=1,review_revision=review_revision+1,
          updated_at=now(),review_due_at=now()+review_hours*interval '1 hour',review_reminded_at=NULL,overdue_reminded=false WHERE id=$1`,[selected]);
        await client.query("UPDATE notifications SET read_at=now() WHERE proposal_id=$1 AND title=$2 AND read_at IS NULL",[selected,commentTitle]);
        const submission = await record(client,selected,user.id,"submitted",{submission:item});
        await client.query(`INSERT INTO proposal_submission_attachments(submission_id,attachment_id)
          SELECT $2,id FROM proposal_attachments WHERE proposal_id=$1 AND removed_at IS NULL`,[selected,submission]);
        for (const row of route) if (row.stage === 1) await notifyReviewer(client,selected,row.employee_id,user.id);
        await notifyWatchers(client,selected,user.id,"Tờ trình đã được gửi duyệt.");
      }
    }
    return "/to-trinh/" + selected;
  });
}

async function addProposalComment(client,item,user,form) {
  const stillVisible = await client.query("SELECT can_view_proposal($1,$2) AS allowed",[user.id,item.id]);
  if (item.status === "cancelled") invalid("Tờ trình đã hủy. Trao đổi được giữ lại để tra cứu.");
  if (item.status === "draft" || !stillVisible.rows[0].allowed) invalid("Chỉ người có quyền xem hồ sơ đã gửi mới được trao đổi.");
  const {rows:[submission]} = await client.query(latestSubmission,[item.id]);
  if (!submission || form.get("submission") !== submission.id) invalid("Tờ trình đã chuyển lượt gửi. Mở lại hồ sơ trước khi gửi trao đổi.");
  const message = field(form,"message",2000);
  const requestId = form.get("request_id");
  if (typeof requestId !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId)) invalid("Biểu mẫu đã thay đổi. Hãy tải lại trang.");
  const { rowCount } = await client.query(`INSERT INTO proposal_comments(proposal_id,author_id,request_id,body,submission_id)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT (proposal_id,author_id,request_id) DO NOTHING`,[item.id,user.id,requestId,message,submission.id]);
  if (rowCount) {
    await client.query(`WITH recipients AS (
      SELECT author_id AS id FROM proposals WHERE id=$1
      UNION SELECT employee_id FROM proposal_reviewers WHERE proposal_id=$1
      UNION SELECT employee_id FROM proposal_watchers WHERE proposal_id=$1
    )
    INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body)
    SELECT $1,e.id,$2,$3,'Mở hồ sơ để đọc trao đổi.'
    FROM recipients r JOIN employees e ON e.id=r.id
    WHERE e.id<>$2 AND e.active AND e.deleted_at IS NULL AND NOT e.must_change_password AND can_view_proposal(e.id,$1)
      AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.proposal_id=$1 AND n.recipient_id=e.id
        AND n.title=$3 AND n.read_at IS NULL)`,[item.id,user.id,commentTitle]);
  }
  return "/to-trinh/" + item.id + "#trao-doi";
}
