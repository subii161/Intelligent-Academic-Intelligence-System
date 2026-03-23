const { createCanvas } = require('canvas');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

async function createMarksheet(filename, name, reg_no, dob, printed_marks, qr_marks) {
    // Create blank image
    const canvas = createCanvas(800, 600);
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 800, 600);

    // Draw Text
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 40px Arial';
    ctx.fillText('GOVERNMENT BOARD OF EDUCATION', 40, 60);

    ctx.font = '30px Arial';
    ctx.fillText(`Name: ${name}`, 50, 150);
    ctx.fillText(`Permanent Register Number: ${reg_no}`, 50, 220);
    ctx.fillText(`Date of Birth: ${dob}`, 50, 290);
    ctx.fillText(`Total Marks: ${printed_marks}`, 50, 360);

    // Generate QR Code data (MUST BE JSON)
    const qrData = {
        name: name,
        permanentRegisterNumber: reg_no,
        dob: dob,
        marks: String(qr_marks)
    };

    // Create QR Code as DataURL, then draw it onto canvas
    const qrDataURL = await QRCode.toDataURL(JSON.stringify(qrData), {
        width: 250,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' }
    });

    // We need to load this DataURL back into an Image to draw it
    const { Image } = require('canvas');
    const qrImg = new Image();
    qrImg.src = qrDataURL;

    // Paste QR Code onto the main canvas
    ctx.drawImage(qrImg, 450, 200, 250, 250);

    // Save to file
    const outPath = path.join(__dirname, '..', filename);
    const out = fs.createWriteStream(outPath);
    const stream = canvas.createPNGStream();
    stream.pipe(out);

    out.on('finish', () => console.log(`Created: ${filename}`));
}

async function run() {
    await createMarksheet("valid_marksheet_new.png", "Lilly S", "1234589", "15-08-2005", 151, 151);
    await createMarksheet("forged_marksheet_new.png", "Lilly S", "1234589", "15-08-2005", 499, 151);
    console.log("Test marksheets generated successfully in the root folder.");
}

run().catch(console.error);
