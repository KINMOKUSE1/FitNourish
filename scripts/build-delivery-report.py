"""Build the course archive from the supplied template and reviewed Markdown."""
import argparse
import re
from pathlib import Path
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TEMPLATE = Path("C:/Users/dwit1/xwechat_files/wxid_dg187e64ko3u22_288f/msg/file/2027-01/26项目文档模板.docx")
DEST = ROOT / "docs/delivery"
NAME = "第八组-FitNourish-项目考核存档资料"


def clean(text):
    text = re.sub(r"!?\[([^]]+)\]\([^)]+\)", r"\1", text)
    return text.replace("**", "").replace("`", "")


def shade(cell, color):
    node = OxmlElement("w:shd")
    node.set(qn("w:fill"), color)
    cell._tc.get_or_add_tcPr().append(node)


def table(doc, rows):
    t = doc.add_table(rows=1, cols=len(rows[0]))
    t.style = "Table Grid"
    t.autofit = True
    for row_index, data in enumerate(rows):
        cells = t.rows[0].cells if row_index == 0 else t.add_row().cells
        for cell, value in zip(cells, data):
            cell.text = clean(value)
            for p in cell.paragraphs:
                p.paragraph_format.space_after = Pt(4)
                p.paragraph_format.space_before = Pt(4)
                for run in p.runs:
                    run.font.size = Pt(9.5)
                    run.font.name = "宋体"
                    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "宋体")
                    if row_index == 0:
                        run.bold = True
            if row_index == 0:
                shade(cell, "F2F2F0")
        trpr = t.rows[row_index]._tr.get_or_add_trPr()
        trpr.append(OxmlElement("w:cantSplit"))
        if row_index == 0:
            trpr.append(OxmlElement("w:tblHeader"))
    doc.add_paragraph().paragraph_format.space_after = Pt(1)


def build(template):
    doc = Document(template)
    for section in doc.sections:
        section.page_width = Cm(21)
        section.page_height = Cm(29.7)
        section.left_margin = section.right_margin = Cm(2.2)
        section.top_margin = Cm(2)
        section.bottom_margin = Cm(1.8)
    for name in ["Normal", "Body Text", "List Paragraph", "Heading 1", "Heading 2", "Heading 3", "Title"]:
        if name not in doc.styles:
            doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    if "Table Grid" not in doc.styles:
        doc.styles.add_style("Table Grid", WD_STYLE_TYPE.TABLE)
    for name in ["Normal", "Body Text", "List Paragraph"]:
        s = doc.styles[name]
        s.font.name = "宋体"
        s.font.size = Pt(10.5)
        s.element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "宋体")
        s.paragraph_format.line_spacing = 1.15
        s.paragraph_format.space_after = Pt(4)
        s.paragraph_format.widow_control = True
    for name, size in [("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 11)]:
        s = doc.styles[name]
        s.font.name = "黑体"
        s.element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "黑体")
        s.font.size = Pt(size)
        s.font.color.rgb = RGBColor.from_string("262622")
        s.paragraph_format.keep_with_next = True
        s.paragraph_format.space_before = Pt(10)
        s.paragraph_format.space_after = Pt(5)
    # Preserve all school content while keeping the cover and rubric together.
    for para in doc.paragraphs:
        for br in list(para._p.iter(qn("w:br"))):
            if br.get(qn("w:type")) == "page":
                br.getparent().remove(br)
        para.paragraph_format.space_before = Pt(2)
        para.paragraph_format.space_after = Pt(2)
        para.paragraph_format.line_spacing = 1
        para.paragraph_format.page_break_before = False
        para.paragraph_format.keep_with_next = False
        num = para._p.find("w:pPr/w:numPr", para._p.nsmap)
        if num is not None:
            num.getparent().remove(num)
    for original_table in doc.tables:
        for row in original_table.rows:
            row.height = None
            row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
            for cell in row.cells:
                for para in cell.paragraphs:
                    para.paragraph_format.space_before = Pt(1)
                    para.paragraph_format.space_after = Pt(1)
                    para.paragraph_format.line_spacing = 1
                    para.paragraph_format.keep_with_next = False
                    for run in para.runs:
                        run.font.size = Pt(9)
    # Fill only the user-specified contribution details.
    member = doc.tables[0].rows[1].cells
    member[0].text = "卢宇轩"
    member[1].text = "240141840"
    member[2].text = "50%"
    doc.paragraphs[11].text = "项目名称：FitNourish 训练与营养协作系统（第八组）"
    doc.paragraphs[12].text = "项目仓库地址：https://github.com/KINMOKUSE1/FitNourish"
    doc.paragraphs[13].text = "项目演示地址：http://127.0.0.78:5178/login"
    doc.paragraphs[14].text = "小组成员分工：卢宇轩（240141840，贡献度 50%）；其他成员按实际分工填写。"
    doc.paragraphs[15].text = ""
    for para in list(doc.paragraphs):
        if not para.text.strip() and not para._p.xpath(".//w:drawing"):
            para._p.getparent().remove(para._p)
    doc.add_page_break()
    title = doc.add_paragraph("FitNourish 项目开发与交付报告", "Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.add_paragraph("第八组 · 软件工程 · 2026—2027 学年第 1 学期").alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.add_paragraph("材料索引：需求与十项任务、系统设计、实现成果、AI 协作、集成验证、运行交接。")
    lines = (DEST / "project-report.md").read_text(encoding="utf8").splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("## 二、"))
    i = start
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue
        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                data = [x.strip() for x in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", x) for x in data):
                    rows.append(data)
                i += 1
            table(doc, rows)
            continue
        if line.startswith("!["):
            target = re.search(r"\(([^)]+)\)", line).group(1)
            caption = re.search(r"!\[([^]]+)\]", line).group(1)
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            width = Cm(5.2 if "student-" in target else 16)
            p.add_run().add_picture(str(DEST / target), width=width)
            p.paragraph_format.keep_with_next = True
            cp = doc.add_paragraph(caption + " · 当前应用模拟数据")
            cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cp.paragraph_format.space_after = Pt(10)
        elif line.startswith("### "):
            doc.add_heading(clean(line[4:]), level=2)
        elif line.startswith("## "):
            h = doc.add_heading(clean(line[3:]), level=1)
            h.paragraph_format.keep_with_next = True
        else:
            para = doc.add_paragraph(clean(line))
            following = next((item.strip() for item in lines[i + 1:] if item.strip()), "")
            if following.startswith("!["):
                para.paragraph_format.keep_with_next = True
        i += 1
    footer = doc.sections[0].footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("第八组 · FitNourish  |  ").font.size = Pt(9)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    footer._p.append(field)
    doc.core_properties.title = "第八组 FitNourish 项目考核存档资料"
    doc.core_properties.author = "卢宇轩"
    doc.core_properties.subject = "软件工程课程项目存档"
    doc.core_properties.comments = "依据当前实现、真实测试记录和学校标准模板生成。"
    output = DEST / (NAME + ".docx")
    doc.save(output)
    print(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--template", type=Path, default=DEFAULT_TEMPLATE)
    build(parser.parse_args().template)
