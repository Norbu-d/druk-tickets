import { Anek_Latin, Dela_Gothic_One } from "next/font/google";

const display = Dela_Gothic_One({ weight: "400", subsets: ["latin"], variable: "--f-display" });
const text = Anek_Latin({ subsets: ["latin"], variable: "--f-text" });

export const showFonts = `${display.variable} ${text.variable}`;
