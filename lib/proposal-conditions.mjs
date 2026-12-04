import { id, invalid } from "./manage.mjs";
import { proposalNumberPattern } from "./proposal-fields.mjs";

export const reviewConditionLabels = {gte:"Từ",gt:"Lớn hơn",lte:"Không quá",lt:"Nhỏ hơn"};

const compare = {gte:(a,b)=>a>=b,gt:(a,b)=>a>b,lte:(a,b)=>a<=b,lt:(a,b)=>a<b};

function scaledNumber(value) {
  const negative = value.startsWith("-");
  const [whole,fraction=""] = (negative ? value.slice(1) : value).split(".");
  const scaled = BigInt(whole)*1000000n + BigInt(fraction.padEnd(6,"0"));
  return negative ? -scaled : scaled;
}

export function parseReviewConditions(raw,fields) {
  if (raw === null) return [];
  if (typeof raw !== "string" || raw.length > 4000) invalid("Điều kiện duyệt không hợp lệ.");
  let rules;
  try { rules = JSON.parse(raw); }
  catch { invalid("Điều kiện duyệt không hợp lệ."); }
  if (!Array.isArray(rules) || rules.length > 7) invalid("Mỗi mẫu tối đa 7 cấp duyệt theo điều kiện.");
  return rules.map(rule=>{
    const field = Number.isInteger(rule?.field) ? fields[rule.field] : null;
    const reviewer = id(rule?.reviewer);
    if (field?.type !== "number" || !field.required || typeof rule.operator !== "string" || !Object.hasOwn(compare,rule.operator) ||
        typeof rule.threshold !== "string" || !proposalNumberPattern.test(rule.threshold) || !reviewer) {
      invalid("Mỗi cấp duyệt theo điều kiện cần một trường số bắt buộc, phép so sánh, ngưỡng và người duyệt.");
    }
    return {field:rule.field,operator:rule.operator,threshold:rule.threshold,reviewer};
  });
}

export function conditionalRoute(base,rules,values) {
  const additional = rules.filter(rule=>{
    const answer = values[rule.field];
    return answer && compare[rule.operator](scaledNumber(answer),scaledNumber(rule.threshold));
  });
  return [...base,...additional.map(rule=>rule.reviewer)];
}

export function baseReviewRoute(route,rules) {
  return route.filter(person=>!rules.some(rule=>rule.reviewer === person));
}
