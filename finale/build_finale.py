"""Cuts the couple out of their portrait for the closing section (Finale.tsx), standing in the frame the way the
helmeted portrait does on the reference: background removed, cropped to head-and-shoulders down to the waist,
flat along the bottom so it sits on the panel's lower edge.

  public/assets/finale/couple.webp

    pip install "rembg[cpu]"
    python finale/build_finale.py
"""

import os

from PIL import Image
from rembg import new_session, remove

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "bride&groom", "WhatsApp Image 2026-11-18 at 12.12.21 PM (1).jpeg")
OUT = os.path.join(HERE, "..", "public", "assets", "finale")
os.makedirs(OUT, exist_ok=True)

photo = Image.open(SRC).convert("RGB")
cut = remove(photo, session=new_session("isnet-general-use"), alpha_matting=True, alpha_matting_foreground_threshold=240, alpha_matting_background_threshold=12, alpha_matting_erode_size=8)

# keep the couple from the top of their heads to the waist; the frame's lower edge cuts them off flat
left, top, right, bottom = cut.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
waist = top + int((bottom - top) * 0.78)
cut = cut.crop((left, max(0, top - 12), right, waist))
cut.thumbnail((900, 1200), Image.LANCZOS)
cut.save(os.path.join(OUT, "couple.webp"), quality=88, method=6)
print(cut.size)
