const Jimp = require('jimp');
const QRCode = require('qrcode');

async function createMarksheet(filename, name, perm_reg_no, dob, printed_marks) {
  try {
    const img = new Jimp(800, 600, '#FFFFFF');

    const fontTitle = await Jimp.loadFont(Jimp.FONT_SANS_32_BLACK);
    const fontText = await Jimp.loadFont(Jimp.FONT_SANS_16_BLACK);

    img.print(fontTitle, 50, 50, "GOVERNMENT BOARD OF EDUCATION");
    img.print(fontText, 50, 150, `Name: ${name}`);
    img.print(fontText, 50, 200, `Permanent Register Number: ${perm_reg_no}`);
    img.print(fontText, 50, 250, `Date of Birth: ${dob}`);
    img.print(fontText, 50, 300, `Total Marks: ${printed_marks}`);

    const qrDataStr = JSON.stringify({
      name: name,
      permanentRegisterNumber: perm_reg_no,
      dob: dob
    });

    const qrBase64 = await QRCode.toDataURL(qrDataStr, { margin: 2, scale: 6 });
    const qrBuffer = Buffer.from(qrBase64.split(',')[1], 'base64');
    
    const qrImg = await Jimp.read(qrBuffer);
    img.composite(qrImg, 450, 150);

    await img.writeAsync(filename);
    console.log(`Generated ${filename}`);

  } catch (err) {
    console.error(`Error generating ${filename}:`, err);
  }
}

async function run() {
  await createMarksheet("valid_marksheet.png", "John Doe", "102345678", "15-08-2005", "485");
  await createMarksheet("forged_marksheet.png", "John Doe", "102345678", "15-08-2005", "499"); 
}

run();
