# BGselector · Check the input contract / 核对输入契约

Build an inventory before comparing the words. Both the English string and the Chinese string must be parseable, and both must ask the caller for the same named controls with the same kinds. “who” as a list of audience choices cannot become a whole-number count. If the translation asks for “staff” where the source asks for “role”, request a correction. A caller may never provide the new input.

A missing other arm or an unreadable message blocks the check. For unsupported inputs (including ordinal numbers, decimal counts or offsets), record REVIEW and escalate instead of inferring safety from a few examples. A parse error and a selector mismatch are separate findings. A matching control inventory only permits the next check.

先核对输入名称和类型。英文用 role 选择分支，中文却用 staff，调用方可能根本没有提供新参数。缺少兜底分支、语法错误和超出检查范围要分开报告。遇到序数、小数数量或偏移量，请转人工复查。
