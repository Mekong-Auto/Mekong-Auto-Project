"""Sinh ảnh catalogue (WebP) cho Customer Portal — cutout, gallery theo phiên bản, hero."""

from PIL import Image, ImageFilter
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
V2 = os.path.join(ROOT, "Data Mekong-Auto", "images_version2")
V1 = os.path.join(ROOT, "frontend", "public", "images")
OUT = os.path.join(ROOT, "frontend", "apps", "customer-portal", "public", "images", "catalog")

CAM24 = os.path.join(V2, "Camry_25HV_2024")
CAM25 = os.path.join(V2, "Camry_20Q_2025")
CAM26 = os.path.join(V2, "Camry_HEV_Luxury_Premium")
CR23 = os.path.join(V2, "Corolla_Cross_18G-Corolla_Cross_18V_2023")
CR26 = os.path.join(V2, "Corolla_Cross_18HEV_dien-Corolla_Cross_18V_xang_2026")
HADV = os.path.join(V2, "28_4x4_AT_Adventure_2024")
H26 = os.path.join(V2, "Pro_28_4x2_AT-Standard_28_4x2_MT-Trailhunter_28_4X4_AT_2026")

CAM_INT = os.path.join(V1, "Toyota_Camry", "General_Illustrations_2026", "interior")
HIL_INT = os.path.join(V1, "Toyota_Hilux", "General_Illustrations_2026", "interior")
CR_INT = os.path.join(V1, "Toyota_Corolla_Cross", "General_Illustrations_2026", "interior")

# ---------------------------------------------------------------- cut-outs
CUTOUTS = {
    # Camry 2024 — 4 màu, cùng một bộ ảnh đồng nhất (2022101016842-1..4)
    "cutout-camry2024-white.webp": f"{CAM24}/2022101016842-1.png",
    "cutout-camry2024-black.webp": f"{CAM24}/2022101016842-2.png",
    "cutout-camry2024-darkgray.webp": f"{CAM24}/2022101016842-3.png",
    "cutout-camry2024-red.webp": f"{CAM24}/2022101016842-4.png",
    # Camry 2025/2026
    "cutout-camry2025-white.webp": f"{CAM26}/webp.webp",
    "cutout-camry2025-black.webp": f"{CAM26}/webp (1).webp",
    "cutout-camry2025-red.webp": f"{CAM26}/webp (2).webp",
    "cutout-camry2025-gray.webp": f"{CAM26}/webp (3).webp",
    "cutout-camry2025-silver.webp": f"{CAM26}/webp (4).webp",
    # Corolla Cross
    "cutout-cross2023-white.webp": f"{CR23}/2022101018437-1.png",
    "cutout-cross2023-silver.webp": f"{CR23}/2022101018437-2.png",
    "cutout-cross2023-black.webp": f"{CR23}/2022101018437-4.png",
    "cutout-cross2023-red.webp": f"{CR23}/2022101018437-5.png",
    "cutout-cross2023-bronze.webp": f"{CR23}/2022101018437-6.png",
    "cutout-cross2023-blue.webp": f"{CR23}/2022101018437-7.png",
    "cutout-cross2026-red.webp": f"{CR26}/webp (1).webp",
    "cutout-cross2026-white.webp": f"{CR26}/webp (2).webp",
    "cutout-cross2026-black.webp": f"{CR26}/webp (25).webp",
    "cutout-cross2026-darkgray.webp": f"{CR26}/webp.webp",
    # Hilux
    "cutout-hiluxadv-silver.webp": f"{HADV}/exterior/20221010233528-1.png",
    "cutout-hiluxadv-black.webp": f"{HADV}/exterior/20221010233528-2.png",
    "cutout-hiluxadv-darkgray.webp": f"{HADV}/exterior/20221010233528-3.png",
    "cutout-hiluxadv-orange.webp": f"{HADV}/exterior/20221010233528-4.png",
    "cutout-hiluxadv-white.webp": f"{HADV}/exterior/20221010233528-5.png",
    "cutout-hiluxadv-red.webp": f"{HADV}/exterior/20221010233528-6.png",
    "cutout-hilux2026-black.webp": f"{H26}/webp (1).webp",
    "cutout-hilux2026-white.webp": f"{H26}/webp (2).webp",
    "cutout-hilux2026-gold.webp": f"{H26}/webp (3).webp",
    "cutout-hilux2026-darkgray.webp": f"{H26}/webp (4).webp",
}

# --------------------------------------------------- gallery theo phiên bản
GALLERY = {
    # Camry 2.5HV 2024
    "camry2024-g1": f"{CAM24}/2022101012831-2.jpg",
    "camry2024-g2": f"{CAM24}/2022101012831-4.jpg",
    "camry2024-g3": f"{CAM24}/camry-2.jpg.webp",
    "camry2024-g4": f"{CAM24}/2022101012831-6.jpg",
    "camry2024-int-1": f"{CAM24}/2022101012656-2.jpg",
    "camry2024-int-2": f"{CAM24}/2022101012656-3.jpg",
    "camry2024-feat-1": f"{CAM24}/2022101012831-7.jpg",
    # Camry 2.0Q 2025
    "camry2025-g1": f"{CAM25}/804b27_25d582f8edf44a27bf022b5855329d48mv2-12.jpg",
    "camry2025-g2": f"{CAM25}/804b27_71c0026345de4429aa5fff4377752b43mv2-7.jpg",
    "camry2025-g3": f"{CAM25}/804b27_bbb2036d2d5e4495ae00866726ce2995mv2-6.jpg",
    "camry2025-g4": f"{CAM25}/804b27_cf42fa0cbaac433f812741db63bbe222mv2-7.jpg",
    "camry2025-int-1": f"{CAM25}/804b27_3d1561b14e69455488e3a89693096b25mv2-6.jpg",
    "camry2025-int-2": f"{CAM25}/a8c690_90198f1a51b141079af02dc6e3380c99mv2-2.jpg",
    "camry2025-feat-1": f"{CAM25}/804b27_7c29474d825d4845bf0fccbd7cd27c4amv2-4.jpg",
    # Camry HEV 2026 — 2 bộ khác nhau cho Luxury / Premium
    "camry2026-g1": f"{CAM26}/webp (10).webp",
    "camry2026-g2": f"{CAM26}/webp (5).webp",
    "camry2026-g3": f"{CAM26}/webp (11).webp",
    "camry2026-g4": f"{CAM26}/webp (9).webp",
    "camry2026-g5": f"{CAM26}/webp (6).webp",
    "camry2026-g6": f"{CAM26}/webp (7).webp",
    "camry2026-g7": f"{CAM26}/webp (8).webp",
    "camry2026-int-3": os.path.join(
        CAM_INT, "1793693066640_281827867772496932_2633334277917370694_7e37bcb7c6efe99f63f2094cff1a0e6a.jpg"
    ),
    "camry2026-int-4": os.path.join(
        CAM_INT, "1793693082189_281827867772496932_2633334277917370694_ba836507c0efe6f1ed88c456c49540b4.jpg"
    ),
    "camry-engine": f"{CAM26}/webp (16).webp",
    # Corolla Cross 2023 — 2 bộ cho 1.8G / 1.8V
    "cross2023-g1": f"{CR23}/20221010122256-1.jpg",
    "cross2023-g2": f"{CR23}/20221010123140-1.jpg",
    "cross2023-g3": f"{CR23}/20221010123140-4.jpg",
    "cross2023-g4": f"{CR23}/20221010122256-4.jpg",
    "cross2023-g5": f"{CR23}/20221010123140-2.jpg",
    "cross2023-g6": f"{CR23}/20221010123140-3.jpg",
    "cross2023-int-1": f"{CR23}/20221010122256-2.jpg",
    "cross2023-int-2": f"{CR23}/6739F290A23AE3808E27323705C332C2.jpg",
    "cross2023-int-3": f"{CR23}/20221010123140-13.jpg",
    "cross2023-int-4": f"{CR23}/20221010122256-3.jpg",
    "cross2023-feat-1": f"{CR23}/20221010123140-11.jpg",
    "cross2023-feat-2": f"{CR23}/9EC32D2D8AE5C14AB263C7EB438F3BD1.png",
    # Corolla Cross 2026 — 2 bộ cho 1.8V / 1.8HEV
    "cross2026-g1": f"{CR26}/screenshot_1767622146.png",
    "cross2026-g2": f"{CR26}/screenshot_1767622173.png",
    "cross2026-g3": f"{CR26}/screenshot_1767622190.png",
    "cross2026-g4": f"{CR26}/webp (11).webp",
    "cross2026-g5": f"{CR26}/screenshot_1767622156.png",
    "cross2026-g6": f"{CR26}/webp (12).webp",
    "cross2026-int-1": os.path.join(
        CR_INT, "1793702383707_281827867772496932_2633334277917370694_2b887093f0dc855e882e021a00a468f1.jpg"
    ),
    "cross2026-int-2": os.path.join(
        CR_INT, "1793702392228_281827867772496932_2633334277917370694_f5dca32e38c8f0f98513c0b0f3d1eea2.jpg"
    ),
    "cross2026-int-3": f"{CR26}/screenshot_1767622206.png",
    "cross2026-int-4": f"{CR26}/screenshot_1767622225.png",
    "cross2026-feat-1": f"{CR26}/webp (18).webp",
    "cross2026-feat-2": f"{CR26}/webp (6).webp",
    "cross-trunk": f"{CR26}/webp (8).webp",
    # Hilux Adventure 2024
    "hilux2024-g1": f"{HADV}/exterior/20221010124839-4.jpeg",
    "hilux2024-g2": f"{HADV}/exterior/20221010124839-6.jpeg",
    "hilux2024-g3": f"{HADV}/exterior/20221010124839-2.jpeg",
    "hilux2024-int-1": f"{HADV}/interior/0A29F2077DFC3176A9CF04D963062E1F.png",
    "hilux2024-int-2": f"{HADV}/interior/20221010233736-1.jpeg",
    "hilux2024-feat-1": f"{HADV}/features/1167F382E238F656812789057D7CE94C.jpeg",
    # Hilux 2026 — 3 bộ cho Standard / Pro / Trailhunter
    "hilux2026-g1": f"{H26}/webp (6).webp",
    "hilux2026-g2": f"{H26}/webp (7).webp",
    "hilux2026-g3": f"{H26}/webp (8).webp",
    "hilux2026-g4": f"{H26}/webp (11).webp",
    "hilux2026-g5": f"{H26}/webp (10).webp",
    "hilux2026-g6": f"{H26}/webp (5).webp",
    "hilux2026-g7": f"{H26}/webp (20).webp",
    "hilux2026-g8": f"{H26}/webp (24).webp",
    "hilux2026-g9": f"{H26}/webp (9).webp",
    "hilux2026-int-1": os.path.join(
        HIL_INT, "1793688422109_281827867772496932_2633334277917370694_cda94e8fb99a65c0eca3e3cafa48a4ac.jpg"
    ),
    "hilux2026-int-2": os.path.join(
        HIL_INT, "1793688426081_281827867772496932_2633334277917370694_d8dd37e36da79b0053828036c4c0abeb.jpg"
    ),
    "hilux2026-int-3": os.path.join(
        HIL_INT, "1793688429580_281827867772496932_2633334277917370694_32824efdb674058e3840d745dcd247fa.jpg"
    ),
    "hilux2026-int-4": os.path.join(
        HIL_INT, "1793688432691_281827867772496932_2633334277917370694_20967aaf4daf4694a7c60d5d6709426a.jpg"
    ),
    "hilux-chassis": f"{H26}/webp (14).webp",
    # Ảnh nội thất dùng lại cho gallery
    "camry2026-int-1": os.path.join(
        CAM_INT, "1793693058427_281827867772496932_2633334277917370694_dc37df8962277ace545050cdd887e194.jpg"
    ),
    "camry2026-int-2": os.path.join(
        CAM_INT, "1793693062487_281827867772496932_2633334277917370694_d08c32eb175912a85bda864d705196f5.jpg"
    ),
}

# ------------------------------------------------------------ hero (giữ cũ)
HEROES = [
    (f"{CAM25}/804b27_25d582f8edf44a27bf022b5855329d48mv2-12.jpg", "hero-camry.webp", 2400, 1.9),
]

TARGET_CUTOUT_WIDTH = 1100


def save(im, name, quality):
    im.save(os.path.join(OUT, name), "WEBP", quality=quality, method=6)
    print(f"  {name:26} {str(im.size):14} {os.path.getsize(os.path.join(OUT, name)) / 1024:6.0f} KB")


def build_cutout(name, src):
    im = Image.open(src).convert("RGBA")
    box = im.split()[-1].getbbox()
    if box:
        im = im.crop(box)
    if im.width < TARGET_CUTOUT_WIDTH:
        im = im.resize(
            (TARGET_CUTOUT_WIDTH, round(im.height * TARGET_CUTOUT_WIDTH / im.width)), Image.LANCZOS
        )
        rgb = im.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.1, percent=85, threshold=2))
        im = Image.merge("RGBA", (*rgb.split(), im.split()[-1]))
    save(im, name, 88)


def build_photo(name, src, width=1500, aspect=1.5, quality=84):
    im = Image.open(src).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    if aspect:
        w, h = im.size
        if w / h > aspect:
            nw = int(h * aspect)
            left = (w - nw) // 2
            im = im.crop((left, 0, left + nw, h))
        else:
            nh = int(w / aspect)
            top = max(0, (h - nh) // 2)
            im = im.crop((0, top, w, top + nh))
    save(im, name, quality)


def main():
    os.makedirs(OUT, exist_ok=True)

    print("Cut-out:")
    for name, src in CUTOUTS.items():
        if not os.path.exists(src):
            print("  MISSING", name, src)
            continue
        build_cutout(name, src)

    print("\nGallery:")
    for key, src in GALLERY.items():
        if not os.path.exists(src):
            print("  MISSING", key, src)
            continue
        build_photo(key + ".webp", src)

    print("\nHero:")
    for src, name, width, aspect in HEROES:
        if os.path.exists(src):
            build_photo(name, src, width, aspect, 82)

    files = [f for f in os.listdir(OUT) if f.endswith(".webp")]
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in files)
    print(f"\n{len(files)} file WebP · {total / 1024 / 1024:.1f} MB")


if __name__ == "__main__":
    main()
