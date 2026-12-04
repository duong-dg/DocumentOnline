import { query, transaction } from "./db.mjs";
import { fileFrom, id, invalid } from "./manage.mjs";

export const proposalStatuses = { draft:"Nháp", submitted:"Chờ duyệt", approved:"Đã duyệt", returned:"Trả lại" };
export const proposalEvents = { created:"Tạo bản nháp", submitted:"Gửi duyệt", approved:"Duyệt", returned:"Trả lại", withdrawn:"Thu hồi" };

export async function proposalReviewers(user) {
  return (await query(`SELECT e.id,e.display_name || ' · ' || e.username AS name FROM employees e
    WHERE e.id<>$1 AND can_review_proposal(e.id) ORDER BY e.display_name,e.id`,[user.id])).rows;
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

async function record(client, proposal, actor, event, note=null, submission=null) {
  await client.query(`INSERT INTO proposal_events(proposal_id,actor_id,event,note,submission_title,submission_body)
    VALUES ($1,$2,$3,$4,$5,$6)`,[proposal,actor,event,note,submission?.title ?? null,submission?.body ?? null]);
}

async function attachment(client, proposal, file) {
  await client.query("INSERT INTO proposal_attachments(proposal_id,file_name,media_type,file_content) VALUES ($1,$2,$3,$4)",[proposal,...file]);
}

async function notify(client,{proposal,recipient,sender,title,body}) {
  await client.query("INSERT INTO notifications(proposal_id,recipient_id,sender_id,title,body) VALUES ($1,$2,$3,$4,$5)",
    [proposal,recipient,sender,title,body]);
}

export async function changeProposal(user, operation, form) {
  const selected = id(form.get("proposal"));
  if (operation !== "create" && !selected) invalid("Tờ trình không hợp lệ.");
  const editing = operation === "create" || operation === "edit";
  const title = editing ? field(form,"title",200) : null;
  const body = editing ? field(form,"body",12000) : null;
  const upload = form.get("file");
  const file = operation === "attach" || (operation === "create" && upload instanceof File && upload.size > 0)
    ? await fileFrom(form) : null;

  return transaction(async client => {
    if (operation === "create") {
      const reviewer = await reviewerId(client,form.get("reviewer"),user.id);
      const rawTemplate = form.get("template");
      let template = null;
      if (rawTemplate !== null) {
        const templateId = id(rawTemplate);
        if (!templateId) invalid("Mẫu tờ trình không hợp lệ.");
        const { rows } = await client.query("SELECT id,name FROM proposal_templates WHERE id=$1 AND active FOR SHARE",[templateId]);
        template = rows[0];
        if (!template) invalid("Mẫu tờ trình đã ngưng dùng. Chọn mẫu khác hoặc tạo tờ trình trống.");
      }
      const { rows:[created] } = await client.query(`INSERT INTO proposals(author_id,reviewer_id,title,body,template_id,template_name)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,[user.id,reviewer,title,body,template?.id ?? null,template?.name ?? null]);
      if (file) await attachment(client,created.id,file);
      await record(client,created.id,user.id,"created");
      return "/to-trinh/" + created.id;
    }

    const { rows:[item] } = await client.query(`SELECT p.* FROM proposals p
      WHERE p.id=$1 AND can_view_proposal($2,p.id) FOR UPDATE OF p`,[selected,user.id]);
    if (!item) invalid("Không tìm thấy tờ trình.");
    const author = item.author_id === user.id;
    const editable = author && ["draft","returned"].includes(item.status);
    const reviewing = ["approve","return"].includes(operation);
    if (reviewing) {
      if (author || item.reviewer_id !== user.id || item.status !== "submitted" ||
          !(await client.query("SELECT can_review_proposal($1) AS allowed",[user.id])).rows[0].allowed) {
        invalid("Bạn không thể xử lý tờ trình ở trạng thái hiện tại.");
      }
      const note = field(form,"note",2000,operation === "return");
      const decision = operation === "approve" ? "approved" : "returned";
      await client.query("UPDATE proposals SET status=$2,updated_at=now() WHERE id=$1",[selected,decision]);
      await record(client,selected,user.id,decision,note || null);
      await notify(client,{proposal:selected,recipient:item.author_id,sender:user.id,title:operation === "approve" ? "Tờ trình đã được duyệt" : "Tờ trình được trả lại",
        body:"Mở tờ trình để xem kết quả xử lý."});
    } else if (operation === "withdraw") {
      if (!author || item.status !== "submitted") invalid("Chỉ người lập có thể thu hồi tờ trình đang chờ duyệt.");
      await client.query("UPDATE proposals SET status='draft',updated_at=now() WHERE id=$1",[selected]);
      await record(client,selected,user.id,"withdrawn");
    } else {
      if (!editable) invalid("Chỉ được sửa bản nháp hoặc tờ trình bị trả lại.");
      if (operation === "edit") {
        const reviewer = await reviewerId(client,form.get("reviewer"),user.id);
        await client.query("UPDATE proposals SET status='draft',title=$2,body=$3,reviewer_id=$4,updated_at=now() WHERE id=$1",
          [selected,title,body,reviewer]);
      } else if (operation === "attach") {
        const { rows:[count] } = await client.query("SELECT count(*)::int AS total FROM proposal_attachments WHERE proposal_id=$1",[selected]);
        if (count.total >= 10) invalid("Mỗi tờ trình tối đa 10 tệp đính kèm.");
        await attachment(client,selected,file);
        await client.query("UPDATE proposals SET status='draft',updated_at=now() WHERE id=$1",[selected]);
      } else if (operation === "remove-file") {
        const fileId = id(form.get("attachment"));
        if (!fileId || !(await client.query("DELETE FROM proposal_attachments WHERE proposal_id=$1 AND id=$2",[selected,fileId])).rowCount) {
          invalid("Không tìm thấy tệp đính kèm.");
        }
        await client.query("UPDATE proposals SET status='draft',updated_at=now() WHERE id=$1",[selected]);
      } else if (operation === "submit") {
        await reviewerId(client,item.reviewer_id,user.id);
        await client.query("UPDATE proposals SET status='submitted',updated_at=now() WHERE id=$1",[selected]);
        await record(client,selected,user.id,"submitted",null,item);
        await notify(client,{proposal:selected,recipient:item.reviewer_id,sender:user.id,title:"Có tờ trình chờ duyệt",
          body:"Mở tờ trình để xem nội dung và xử lý."});
      }
    }
    return "/to-trinh/" + selected;
  });
}
