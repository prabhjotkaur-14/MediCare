// UPI receiving account (Union Bank of India ****3927, via Google Pay).
// Defaults match the account shown in the QR screenshot; can be overridden in .env
module.exports = {
  upiId: process.env.UPI_ID || "anuyadav73091-1@okhdfcbank",
  payeeName: process.env.UPI_PAYEE_NAME || "Daksh Yadav",
  currency: "INR",
};
