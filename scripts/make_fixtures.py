"""Generate realistic fictional lab report fixtures for tests/demo/verification."""
from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(OUT, exist_ok=True)

def font(size):
    for cand in [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]:
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            continue
    return ImageFont.load_default()

def font_bold(size):
    try:
        return ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", size)
    except Exception:
        return font(size)

def arabic_font(size):
    for cand in [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
    ]:
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            continue
    return ImageFont.load_default()

ROWS_EN = [
    ("Hemoglobin", "13.2", "g/dL", "13.0 - 17.0", ""),
    ("Hematocrit", "38.1", "%", "40.0 - 50.0", "L"),
    ("WBC", "9.8", "x10^3/uL", "4.0 - 11.0", ""),
    ("RBC", "4.85", "x10^6/uL", "4.50 - 5.90", ""),
    ("MCV", "78.5", "fL", "80.0 - 100.0", "L"),
    ("MCH", "27.2", "pg", "27.0 - 33.0", ""),
    ("Platelets", "212", "x10^3/uL", "150 - 410", ""),
    ("Glucose (Fasting)", "92", "mg/dL", "70 - 100", ""),
    ("Creatinine", "0.95", "mg/dL", "0.70 - 1.30", ""),
    ("ALT", "24", "U/L", "7 - 56", ""),
    ("AST", "21", "U/L", "5 - 40", ""),
    ("Cholesterol (Total)", "188", "mg/dL", "125 - 200", ""),
    ("LDL", "118", "mg/dL", "< 130", ""),
    ("HDL", "52", "mg/dL", "> 40", ""),
    ("Triglycerides", "96", "mg/dL", "< 150", ""),
    ("TSH", "1.85", "uIU/mL", "0.27 - 4.20", ""),
    ("Vitamin D", "18", "ng/mL", "30 - 100", "L"),
]

ROWS_AR = [
    ("الهيموجلوبين", "11.2", "جم/دل", "12.0 - 16.0", "منخفض"),
    ("الهيماتوكريت", "33.5", "%", "36.0 - 48.0", "منخفض"),
    ("خلايا الدم البيضاء", "7.4", "x10^3/ميكرولتر", "4.0 - 11.0", ""),
    ("خلايا الدم الحمراء", "4.10", "x10^6/ميكرولتر", "3.80 - 5.20", ""),
    ("MCV", "81.0", "فيمتولتر", "80.0 - 100.0", ""),
    ("الصفائح الدموية", "240", "x10^3/ميكرولتر", "150 - 410", ""),
    ("الجلوكوز (صائم)", "108", "ملجم/دل", "70 - 100", "مرتفع"),
    ("الكرياتينين", "1.4", "ملجم/دل", "0.60 - 1.20", "مرتفع"),
    ("ALT", "35", "وحدة/لتر", "7 - 56", ""),
    ("فيتامين د", "14", "نانوجرام/مل", "30 - 100", "منخفض"),
]

def draw_table(img, title, rows, lang="en"):
    d = ImageDraw.Draw(img)
    W, H = img.size
    d.rectangle([0, 0, W, H], fill="white")
    tf = font_bold(30) if lang == "en" else arabic_font(30)
    d.text((40, 40), title, fill="black", font=tf)
    d.text((40, 90), "Patient: Fictional Test  |  Age: 34  |  Date: 2026-08-10", fill=(80, 80, 80), font=font(16))
    d.line([(40, 130), (W - 40, 130)], fill=(180, 180, 180), width=2)
    y = 160
    name_col = 40
    val_col = 260
    unit_col = 360
    range_col = 480
    flag_col = 600
    head_font = font_bold(18) if lang == "en" else arabic_font(18)
    body_font = font(20) if lang == "en" else arabic_font(20)
    hdr = ["Test", "Result", "Unit", "Reference Range", "Flag"] if lang == "en" else ["الفحص", "النتيجة", "الوحدة", "النطاق المرجعي", "العلم"]
    d.text((name_col, y), hdr[0], fill=(60, 60, 60), font=head_font)
    d.text((val_col, y), hdr[1], fill=(60, 60, 60), font=head_font)
    d.text((unit_col, y), hdr[2], fill=(60, 60, 60), font=head_font)
    d.text((range_col, y), hdr[3], fill=(60, 60, 60), font=head_font)
    d.text((flag_col, y), hdr[4], fill=(60, 60, 60), font=head_font)
    y += 45
    for r in rows:
        d.line([(40, y - 8), (W - 40, y - 8)], fill=(235, 235, 235), width=1)
        vals = [r[0], r[1], r[2], r[3], r[4]]
        xs = [name_col, val_col, unit_col, range_col, flag_col]
        for v, x in zip(vals, xs):
            if lang == "ar" and x in (name_col, range_col):
                d.text((W - x - 300, y), v, fill="black", font=body_font)
            else:
                d.text((x, y), v, fill="black", font=body_font)
        y += 45
    d.line([(40, y + 8), (W - 40, y + 8)], fill=(180, 180, 180), width=2)
    d.text((40, y + 30), "Laboratory: Fictional Lab  |  This is a fictional sample report for demonstration.", fill=(120, 120, 120), font=font(14))

img_en = Image.new("RGB", (900, 1000), "white")
draw_table(img_en, "BLOOD TEST REPORT - Fictional Lab", ROWS_EN, "en")
img_en.save(os.path.join(OUT, "sample-report-en.png"))

img_ar = Image.new("RGB", (900, 900), "white")
draw_table(img_ar, "تقرير الفحوصات المخبرية - مختبر تجريبي", ROWS_AR, "ar")
img_ar.save(os.path.join(OUT, "sample-report-ar.png"))

print("fixtures written:", os.listdir(OUT))
