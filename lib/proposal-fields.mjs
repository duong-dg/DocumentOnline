import { invalid } from "./manage.mjs";

export const maxProposalFields = 12;
export const proposalNumberPattern = /^-?\d{1,16}(?:\.\d{1,6})?$/;
export const proposalFieldTypes = {
  text:"Văn bản ngắn", long:"Văn bản dài", number:"Số", date:"Ngày", choice:"Danh sách chọn", yesno:"Có / Không"
};

const stringValue = (input,max) => {
  if (typeof input !== "string" || input.includes("\0") || input.length > max) invalid("Kiểm tra nội dung biểu mẫu.");
  return input.trim();
};

export function parseProposalFields(raw) {
  if (raw === null) return null;
  if (typeof raw !== "string" || raw.length > 26000) invalid("Biểu mẫu vượt giới hạn.");
  let fields;
  try { fields = JSON.parse(raw); }
  catch { invalid("Cấu hình biểu mẫu không hợp lệ."); }
  if (!Array.isArray(fields) || fields.length > maxProposalFields) invalid("Mỗi mẫu tối đa 12 trường.");
  const labels = new Set();
  return fields.map(field => {
    if (!field || typeof field !== "object" || !Object.hasOwn(proposalFieldTypes,field.type)) invalid("Loại trường không hợp lệ.");
    const label = stringValue(field.label,100);
    const known = label.normalize("NFC").toLowerCase();
    if (!label || labels.has(known)) invalid("Mỗi trường cần tên riêng.");
    labels.add(known);
    const result = {label,type:field.type,required:field.required === true};
    if (field.type === "choice") {
      if (!Array.isArray(field.options) || field.options.length < 2 || field.options.length > 20) {
        invalid("Danh sách chọn cần từ 2 đến 20 lựa chọn.");
      }
      const options = field.options.map(option => stringValue(option,80));
      if (options.some(option=>!option) || new Set(options.map(option=>option.normalize("NFC").toLowerCase())).size !== options.length) {
        invalid("Các lựa chọn phải có tên riêng.");
      }
      result.options = options;
    }
    return result;
  });
}

export const fieldChoices = field => field.type === "yesno" ? ["Có","Không"] : (field.options ?? []);

export function reusableProposalValues(source,template) {
  if (!source || !template || source.template_id !== template.id) return [];
  return template.form_fields.map(field=>{
    const index = source.form_fields.findIndex(previous=>previous.label === field.label && previous.type === field.type);
    const value = source.form_values[index] ?? "";
    return field.type === "choice" && !fieldChoices(field).includes(value) ? "" : value;
  });
}

function validDate(value) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+"T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function checkValue(field,input,sending) {
  const value = stringValue(input,field.type === "long" ? 2000 : 200);
  if (!value) {
    if (sending && field.required) invalid(`Điền trường bắt buộc: ${field.label}.`);
    return value;
  }
  const invalidType = field.type === "number" && !proposalNumberPattern.test(value) ||
    field.type === "date" && !validDate(value) ||
    ["choice","yesno"].includes(field.type) && !fieldChoices(field).includes(value);
  if (invalidType) invalid(`Giá trị không hợp lệ: ${field.label}.`);
  return value;
}

export const readProposalFields = (fields,form) => fields.map((field,index)=>checkValue(field,form.get("custom_"+index) ?? "",false));
export const validateProposalFields = (fields,values) => fields.forEach((field,index)=>checkValue(field,values[index] ?? "",true));
