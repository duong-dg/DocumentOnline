export const proposalPriorities = {normal:"Bình thường",high:"Gấp",urgent:"Khẩn"};

export const validProposalPriority = value => typeof value === "string" && Object.hasOwn(proposalPriorities,value);
