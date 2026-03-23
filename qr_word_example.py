import qrcode
from docx import Document
from docx.shared import Inches
import os

def create_qr_and_word():
    # 1. Generate QR Code
    data_to_encode = "https://example.com/student/12345"
    qr = qrcode.QRCode(version=1, box_size=10, border=4)
    qr.add_data(data_to_encode)
    qr.make(fit=True)

    # Save the QR code as an image temporarily
    qr_img = qr.make_image(fill_color="black", back_color="white")
    temp_qr_path = "temp_qr_code.png"
    qr_img.save(temp_qr_path)
    print(f"QR Code generated and saved as {temp_qr_path}")

    # 2. Create a Word Document
    doc = Document()
    doc.add_heading('Student Document with QR Code', 0)
    
    doc.add_paragraph('This is a sample document containing a generated QR code.')
    
    # 3. Insert the QR Code image into the Word Document
    doc.add_picture(temp_qr_path, width=Inches(2.0))
    doc.add_paragraph(f'Encoded Data: {data_to_encode}')
    
    # 4. Save the Word Document
    word_filename = "document_with_qr.docx"
    doc.save(word_filename)
    print(f"Word document saved as {word_filename}")

    # (Optional) Clean up the temporary image file
    if os.path.exists(temp_qr_path):
        os.remove(temp_qr_path)
        print("Temporary QR code image removed.")

if __name__ == "__main__":
    try:
        create_qr_and_word()
    except Exception as e:
        print(f"An error occurred: {e}")
        print("Make sure you have installed the required libraries:")
        print("pip install qrcode[pil] python-docx")
