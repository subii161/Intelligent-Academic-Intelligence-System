import qrcode
from PIL import Image, ImageDraw, ImageFont
import json

def create_marksheet(filename, name, reg_no, dob, printed_marks, qr_marks):
    # Create blank image
    img = Image.new('RGB', (800, 600), color=(255, 255, 255))
    d = ImageDraw.Draw(img)
    
    # Try using default font
    try:
        font = ImageFont.truetype("arial.ttf", 36)
        title_font = ImageFont.truetype("arial.ttf", 48)
    except:
        font = ImageFont.load_default()
        title_font = font

    # Draw Text
    d.text((50, 50), "GOVERNMENT BOARD OF EDUCATION", fill=(0,0,0), font=title_font)
    d.text((50, 150), f"Name: {name}", fill=(0,0,0), font=font)
    d.text((50, 220), f"Permanent Register Number: {reg_no}", fill=(0,0,0), font=font)
    d.text((50, 290), f"Date of Birth: {dob}", fill=(0,0,0), font=font)
    d.text((50, 360), f"Total Marks: {printed_marks}", fill=(0,0,0), font=font)
    
    # Generate QR Code
    qr_data = {
        "name": name,
        "permanentRegisterNumber": reg_no,
        "dob": dob,
        "marks": str(qr_marks)
    }
    
    qr = qrcode.QRCode(version=1, box_size=10, border=4)
    qr.add_data(json.dumps(qr_data))
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="black", back_color="white")
    
    # Paste QR Code
    img.paste(qr_img, (450, 200))
    
    img.save(filename)

create_marksheet("valid_marksheet_new.png", "Lilly S", "1234589", "15-08-2005", 151, 151)
create_marksheet("forged_marksheet_new.png", "Lilly S", "1234589", "15-08-2005", 499, 151)

print("Test marksheets generated successfully.")
