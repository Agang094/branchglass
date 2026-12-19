# BGpartition · Compare outcomes under shared inputs / 用相同输入检查分支

For each string selector, collect all named options on both sides plus one value that matches none. For each nonnegative integer count, collect every exact option, the number 1 and one other number outside that set. Exact options take priority. English cardinal one matches 1. Simplified Chinese uses other for every count unless an exact arm applies.

Use the same assignment on both sides, including repeated reads of a selector. Combine independent controls. Report a concrete input for each kind of mismatch. If the product exceeds budget, request review. Never pass after sampling only a prefix.

For example, if the English singular intentionally omits a count, Chinese may need an explicit =1 arm. A Chinese one arm alone will not perform that job.

合并两种语言的显式选项并补上兜底样例。同一变量重复出现时沿用同一个值。数量限定为非负整数。中文基数的 one 分支不会被自然选中，确需单独处理 1 时可写 =1。超出组合上限时转人工。
