// Unicode decomposition separates Vietnamese accents. Đ and đ need explicit replacements.
export const searchText = expression =>
  `lower(translate(normalize(${expression}, NFD), 'Đđ\u0300\u0301\u0303\u0309\u0323\u0302\u0306\u031b', 'Dd'))`;

export const searchQuery = value => typeof value === "string" ? value.replaceAll("\0","").trim().slice(0,200) : "";

export const searchKey = value => value.normalize("NFD").replace(/\p{M}/gu,"")
  .toLocaleLowerCase("vi").replaceAll("đ","d").trim().replace(/\s+/g," ");
