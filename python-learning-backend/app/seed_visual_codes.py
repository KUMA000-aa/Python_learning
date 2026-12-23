"""给已有主课程题库补齐代码实验室演示代码（不清空进度）。

运行：python -m app.seed_visual_codes
"""
from app.init_db import ensure_schema
from app.visual_codes import apply_visual_codes


def seed_visual_codes() -> dict:
    ensure_schema()
    result = apply_visual_codes()
    print(f"主课程代码可视化已同步：{result['updated']} 题")
    if result["missing"]:
        print("未匹配代码的关卡：" + "、".join(result["missing"]))
    return result


if __name__ == "__main__":
    seed_visual_codes()
