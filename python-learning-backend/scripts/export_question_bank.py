"""导出「程序设计基础B · 课程同步题库」为 Excel / CSV，便于审阅与归档。

默认导出合并后的九章题库（含头歌并入题目），字段：
章节、关卡、题型、题干、选项、正确答案、解析、代码演示、题目ID。

用法：
    python scripts/export_question_bank.py                # 导出到仓库根目录
    python scripts/export_question_bank.py --out 路径.xlsx
"""
import argparse
import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.database import SessionLocal
from app.models.course import Course, Level, Unit
from app.models.question import Question

COURSE_TITLE = "程序设计基础B · 课程同步题库"
TYPE_NAMES = {
    "single_choice": "单选题",
    "true_false": "判断题",
    "fill_blank": "填空题",
    "code_fill": "代码补全",
}
HEADERS = ["题目ID", "章节", "关卡", "题型", "题干", "选项", "正确答案", "解析", "代码演示"]


def _answer_text(question: Question) -> str:
    answer = question.correct_answer or ""
    if question.question_type == "true_false":
        return {"A": "正确", "B": "错误"}.get(answer, answer)
    if question.question_type == "code_fill":
        try:
            parts = json.loads(answer)
        except (TypeError, ValueError):
            return answer
        return "；".join(f"第{i}空：{v}" for i, v in enumerate(parts, 1))
    if question.question_type == "fill_blank":
        return answer.replace("|", " 或 ")
    return answer


def _options_text(question: Question) -> str:
    if not question.options:
        return ""
    try:
        options = json.loads(question.options)
    except (TypeError, ValueError):
        return question.options
    if question.question_type == "true_false":
        return ""
    labels = "ABCDEFGH"
    return "  ".join(f"{labels[i]}. {text}" for i, text in enumerate(options))


def collect_rows():
    db = SessionLocal()
    try:
        course = db.query(Course).filter(Course.title == COURSE_TITLE).first()
        if course is None:
            raise SystemExit(f"未找到课程「{COURSE_TITLE}」，请先运行 python -m app.seed_programming_b")
        rows = []
        units = db.query(Unit).filter(Unit.course_id == course.id).order_by(Unit.order_index).all()
        for unit in units:
            levels = db.query(Level).filter(Level.unit_id == unit.id).order_by(Level.order_index).all()
            for level in levels:
                questions = (
                    db.query(Question)
                    .filter(Question.level_id == level.id)
                    .order_by(Question.order_index)
                    .all()
                )
                for q in questions:
                    rows.append(
                        {
                            "题目ID": q.id,
                            "章节": unit.title,
                            "关卡": level.title,
                            "题型": TYPE_NAMES.get(q.question_type, q.question_type),
                            "题干": q.stem,
                            "选项": _options_text(q),
                            "正确答案": _answer_text(q),
                            "解析": q.explanation or "",
                            "代码演示": q.code or "",
                        }
                    )
        return course, rows
    finally:
        db.close()


def write_csv(path, rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=HEADERS)
        writer.writeheader()
        writer.writerows(rows)


def write_xlsx(path, course, rows):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "题目明细"
    ws.append(HEADERS)
    header_fill = PatternFill("solid", fgColor="2F5597")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")

    for row in rows:
        ws.append([row[h] for h in HEADERS])

    widths = {"A": 8, "B": 24, "C": 18, "D": 10, "E": 46, "F": 52, "G": 18, "H": 46, "I": 44}
    for col, width in widths.items():
        ws.column_dimensions[col].width = width
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(HEADERS))}{ws.max_row}"

    # 统计页：章节 / 关卡 / 题型 / 带代码演示题数
    stat = wb.create_sheet("章节统计")
    stat.append(["章节", "关卡数", "题量", "单选", "判断", "填空", "代码补全", "带代码演示"])
    for cell in stat[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center")

    chapters = []
    for row in rows:
        chapter = row["章节"]
        if not chapters or chapters[-1]["章节"] != chapter:
            chapters.append(
                {"章节": chapter, "关卡": set(), "题量": 0, "单选": 0, "判断": 0, "填空": 0,
                 "代码补全": 0, "带代码演示": 0}
            )
        item = chapters[-1]
        item["关卡"].add(row["关卡"])
        item["题量"] += 1
        key = {"单选题": "单选", "判断题": "判断", "填空题": "填空", "代码补全": "代码补全"}[row["题型"]]
        item[key] += 1
        if row["代码演示"]:
            item["带代码演示"] += 1

    for item in chapters:
        stat.append([
            item["章节"], len(item["关卡"]), item["题量"], item["单选"], item["判断"],
            item["填空"], item["代码补全"], item["带代码演示"],
        ])
    stat.append(["合计", sum(i["关卡"].__len__() for i in chapters), len(rows),
                 sum(i["单选"] for i in chapters), sum(i["判断"] for i in chapters),
                 sum(i["填空"] for i in chapters), sum(i["代码补全"] for i in chapters),
                 sum(i["带代码演示"] for i in chapters)])
    stat[f"A{stat.max_row}"].font = Font(bold=True)
    for col, width in {"A": 34, "B": 8, "C": 8, "D": 8, "E": 8, "F": 8, "G": 10, "H": 12}.items():
        stat.column_dimensions[col].width = width
    stat.freeze_panes = "A2"

    wb.save(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", help="输出文件路径（.xlsx 或 .csv）")
    parser.add_argument("--csv", action="store_true", help="同时输出 CSV")
    args = parser.parse_args()

    course, rows = collect_rows()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    base = args.out or os.path.join(root, f"程序设计基础B-题库-{len(rows)}题.xlsx")
    out = base if os.path.isabs(base) else os.path.join(root, base)

    if out.lower().endswith(".csv"):
        write_csv(out, rows)
    else:
        write_xlsx(out, course, rows)
        if args.csv:
            write_csv(os.path.splitext(out)[0] + ".csv", rows)

    print(f"课程：{course.title}")
    print(f"题量：{len(rows)}")
    print(f"输出：{out}")


if __name__ == "__main__":
    main()
