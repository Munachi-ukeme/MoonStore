// turns a saved phone number into a wa.me link. "0803 123 4567" and "+234 803 123 4567" both work
export const whatsappLink = (number) => {
    const digits = String(number || "").replace(/\D/g, "");

    if (!digits) return "";

    const international = digits.startsWith("0") ? `234${digits.slice(1)}` : digits;

    return `https://wa.me/${international}`;
};