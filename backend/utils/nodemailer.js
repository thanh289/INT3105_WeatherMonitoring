const nodemailer = require("nodemailer");

const mailID = process.env.MAIL_ID;
const appPass = process.env.APP_PASS;
let transporter;

// Only create transporter if email credentials are provided
if (mailID && appPass) {
  transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: mailID,
      pass: appPass,
    },
  });
  console.log("Email notifications enabled");
} else {
  console.warn("Email credentials not provided - alerts will be logged only");
  // Create a dummy transporter that just logs
  transporter = {
    sendMail: async (options) => {
      console.log("Would send email:", options);
      return { response: "Email disabled" };
    }
  };
}

module.exports = transporter;
