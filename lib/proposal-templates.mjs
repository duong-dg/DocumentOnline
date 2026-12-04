import { audit, query, transaction } from "./db.mjs";
import { id, invalid } from "./manage.mjs";

export async function proposalTemplates(includeInactive=false) {
  return (await query(`SELECT id,name,title,body,active FROM proposal_templates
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
  await transaction(async client => {
    if (template) {
      const result = await client.query("UPDATE proposal_templates SET name=$2,title=$3,body=$4,active=$5 WHERE id=$1",
        [template,name,title,body,active]);
      if (!result.rowCount) invalid("Không tìm thấy mẫu.");
    } else {
      await client.query("INSERT INTO proposal_templates(name,title,body,active) VALUES ($1,$2,$3,$4)",[name,title,body,active]);
    }
    await audit(client,user.id,template ? "proposal_template_update" : "proposal_template_create");
  });
  return "/to-trinh/mau?saved=1";
}
