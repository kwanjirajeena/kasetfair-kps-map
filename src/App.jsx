// =====================================================================
//  Kaset Fair KPS Map – แผนที่งานเกษตรแฟร์ กำแพงแสน
//  ---------------------------------------------------------------------
//  CONFIG: paste your Google Sheet "Publish to web" CSV link and your
//  Apps Script Web App URL below. While they are left as the
//  placeholders, the app runs in demo mode with built-in mock stalls and
//  simulated submissions.
// =====================================================================
const GOOGLE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ0qgXvEcHqlfloLIH4sqpVeOC-l_O0qB_heYTPIIhRrmF5or2GpGosF7pEPe1xgHi2u2--mx0vc1cG/pub?gid=401667335&single=true&output=csv";
const GOOGLE_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzImmT0YW13hygylcgAGepGHTEzQX_jDC8gRRktUSIsYVvK9mVe43bNWOlSzCimAweO/exec";

/*
  Requirements:  npm i leaflet lucide-react   (Tailwind CSS already set up)
  Geolocation only works on HTTPS (or http://localhost).
  OpenStreetMap's public tile server is fine for an event-sized site; for
  heavy traffic switch TILE_URL to a commercial tile provider.
*/

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Search, X, Plus, Minus, LocateFixed, Map as MapIcon, List, Navigation, Share2,
  MapPin, Clock, Check, Leaf, Star, Send, Maximize, Utensils, Sprout, PawPrint,
  Cross, SquareParking, Camera, LayoutGrid, Loader2, AlertCircle, Crosshair,
} from "lucide-react";

// ---------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------
const CENTER = [14.0225, 99.9746];
const START_ZOOM = 16;
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const HEADER_H = 156;
const NAV_H = 76;
const SUBMIT_LIMIT = 3;                 // max submissions…
const SUBMIT_WINDOW_MS = 60 * 60 * 1000; // …per hour, per browser
const REFRESH_MS = 5 * 60 * 1000;        // re-fetch approved stalls every 5 min
const LS_SUBMITS = "kfkps_submit_log_v1";
const LS_REVIEWS = "kfkps_reviews_v1";
const PLACEHOLDER_CSV = "YOUR_CSV_URL_HERE";
const PLACEHOLDER_GAS = "YOUR_APPS_SCRIPT_URL_HERE";
const STAR_ON = "#FACC15";
const STAR_OFF = "#D1D5DB";

// Raw SVG paths, used inside Leaflet divIcons (plain HTML, not React)
const PATHS = {
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  plant: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  pets: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10z"/>',
  wc: '<circle cx="6.5" cy="4.5" r="2"/><path d="M6.5 9v12"/><path d="M3.5 11.5h6"/><path d="M12 3v18"/><circle cx="17.5" cy="4.5" r="2"/><path d="M17.5 9l-3 7h6z"/><path d="M17.5 16v5"/>',
  aid: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8"/><path d="M8 12h8"/>',
  park: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
  view: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
};
const svgStr = (paths, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const CROWN_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="#78350F" aria-hidden="true"><path d="M11.6 3.3a.5.5 0 0 1 .8 0l3 5.6a1 1 0 0 0 1.5.3l4.3-3.7a.5.5 0 0 1 .8.5l-2.8 10.3a1 1 0 0 1-1 .7H5.8a1 1 0 0 1-1-.7L2 6a.5.5 0 0 1 .8-.5l4.3 3.7a1 1 0 0 0 1.5-.3z"/></svg>';

function WcIcon({ size = 20, className = "", strokeWidth = 2.2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS.wc }} />
  );
}
function CrownIcon() {
  return <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: CROWN_SVG }} className="inline-flex" />;
}

const CATS = {
  food:  { label: "ของกิน", color: "#F59E0B", ink: "#451A03", dark: "#92400E", tint: "#FEF3C7", Icon: Utensils, vendor: true },
  plant: { label: "ต้นไม้/เกษตร", color: "#15803D", ink: "#FFFFFF", dark: "#166534", tint: "#DCFCE7", Icon: Sprout, vendor: true },
  pets:  { label: "สัตว์เลี้ยง/ปศุสัตว์", color: "#7C3AED", ink: "#FFFFFF", dark: "#6D28D9", tint: "#EDE9FE", Icon: PawPrint, vendor: true },
  wc:    { label: "ห้องน้ำ", color: "#2563EB", ink: "#FFFFFF", dark: "#1D4ED8", tint: "#DBEAFE", Icon: WcIcon, vendor: false },
  aid:   { label: "จุดทิ้งขยะ/ปฐมพยาบาล", color: "#DC2626", ink: "#FFFFFF", dark: "#B91C1C", tint: "#FEE2E2", Icon: Cross, vendor: false },
  park:  { label: "ที่จอดรถ/ทางออก", color: "#334155", ink: "#FFFFFF", dark: "#334155", tint: "#E2E8F0", Icon: SquareParking, vendor: false },
  view:  { label: "จุดชมวิว", color: "#0E7490", ink: "#FFFFFF", dark: "#155E75", tint: "#CFFAFE", Icon: Camera, vendor: false },
};
const CHIPS = [
  ["all", "ทั้งหมด", LayoutGrid], ["food", "ของกิน", Utensils], ["plant", "ต้นไม้/เกษตร", Sprout],
  ["pets", "สัตว์เลี้ยง/ปศุสัตว์", PawPrint], ["wc", "ห้องน้ำ", WcIcon], ["aid", "จุดทิ้งขยะ/ปฐมพยาบาล", Cross],
  ["park", "ที่จอดรถ/ทางออก", SquareParking],
];
// Accepts either the key or the Thai label in the sheet's "category" column
const CAT_ALIASES = {
  food: "food", "ของกิน": "food", "อาหาร": "food", "อาหารและเครื่องดื่ม": "food",
  plant: "plant", "ต้นไม้/เกษตร": "plant", "ต้นไม้": "plant", "เกษตร": "plant",
  pets: "pets", "สัตว์เลี้ยง/ปศุสัตว์": "pets", "สัตว์เลี้ยง": "pets", "ปศุสัตว์": "pets",
  wc: "wc", "ห้องน้ำ": "wc",
  aid: "aid", "จุดทิ้งขยะ/ปฐมพยาบาล": "aid", "ปฐมพยาบาล": "aid", "จุดทิ้งขยะ": "aid",
  park: "park", "ที่จอดรถ/ทางออก": "park", "ที่จอดรถ": "park", "ทางออก": "park",
  view: "view", "จุดชมวิว": "view",
};
const normCat = (v) => CAT_ALIASES[String(v || "").trim().toLowerCase()] || CAT_ALIASES[String(v || "").trim()] || "food";

// ---------------------------------------------------------------------
// Mock data. Positions are spread around the campus centre as a demo;
// replace them with real coordinates (or manage them in the Sheet).
// ---------------------------------------------------------------------
const toLL = (x, y) => ({
  lat: +(CENTER[0] + (500 - y) * 7.2e-6).toFixed(6),
  lng: +(CENTER[1] + (x - 500) * 7.4e-6).toFixed(6),
});
const R = (name, stars, text, when) => ({ name, stars, text, when });

const MOCK_STALLS = [
  { id: "m1", name: "ไก่ย่างบางตาลเจ้าดัง", cat: "food", zone: "โซนอาหารและของกิน", booth: "F12", price: "฿60–250", hours: "09:00–21:00", featured: true, ...toLL(790, 385),
    desc: "ไก่ย่างสูตรต้นตำรับ หนังกรอบ เนื้อนุ่ม เสิร์ฟพร้อมน้ำจิ้มแจ่วรสเด็ด", itemsLabel: "เมนูแนะนำ", items: ["ไก่ย่างครึ่งตัว", "ส้มตำปูปลาร้า", "ไส้กรอกอีสาน"],
    tags: ["#ไก่ย่าง", "#ส้มตำ", "#ไส้กรอกอีสาน", "#ข้าวเหนียว"], rating: { avg: 4.8, count: 126 },
    reviews: [R("แพรว", 5, "ไส้กรอกเปรี้ยวกำลังดี ผักสดให้เยอะมาก", "15 นาทีที่แล้ว"), R("ต้อม", 5, "ราคาไม่แพง ร้านหาง่าย อยู่หัวโซนอาหารเลย", "1 ชม.ที่แล้ว"), R("ภูมิ", 4, "ไก่หนังกรอบมาก แต่ช่วงเที่ยงคนเยอะ มาก่อน 11 โมงดีกว่า", "2 ชม.ที่แล้ว")] },
  { id: "m2", name: "ไอศกรีมนมสด ฟาร์มมหาวิทยาลัย", cat: "food", zone: "โซนอาหารและของกิน", booth: "F03", price: "฿25–60", hours: "09:00–21:00", ...toLL(875, 490),
    desc: "นมสดจากฟาร์มโคนมของมหาวิทยาลัย ทำสดใหม่ทุกวันตลอดงาน", itemsLabel: "เมนูแนะนำ", items: ["ไอศกรีมนมสด", "กรีกโยเกิร์ต", "นมพาสเจอร์ไรส์"],
    tags: ["#ไอศกรีมนมสด", "#กรีกโยเกิร์ต", "#นมสด", "#ของฝาก"], rating: { avg: 4.9, count: 88 },
    reviews: [R("มายด์", 5, "กรีกโยเกิร์ตเนื้อแน่น หวานน้อย ถูกใจมาก", "30 นาทีที่แล้ว"), R("บอส", 5, "ไอศกรีมหอมนมจริง ๆ ซื้อนมกลับบ้านด้วย", "3 ชม.ที่แล้ว")] },
  { id: "m3", name: "ก๋วยเตี๋ยวเรือริมสระ", cat: "food", zone: "โซนริมสระพระพิรุณ", booth: "A08", price: "฿40–70", hours: "10:00–20:00", ...toLL(585, 545),
    desc: "ก๋วยเตี๋ยวเรือน้ำข้น พร้อมของทานเล่น นั่งกินชมวิวสระพระพิรุณ", itemsLabel: "เมนูแนะนำ", items: ["ก๋วยเตี๋ยวเรือน้ำตก", "หมึกย่าง", "ไส้กรอกอีสานทอด"],
    tags: ["#ก๋วยเตี๋ยวเรือ", "#หมึกย่าง", "#ไส้กรอกอีสาน", "#น้ำกระเจี๊ยบ"], rating: { avg: 4.5, count: 64 },
    reviews: [R("โอ๊ต", 5, "น้ำซุปเข้มข้น หมึกย่างหอมมาก", "20 นาทีที่แล้ว"), R("ฝน", 4, "นั่งกินริมสระวิวดี แต่รอคิวนิดนึง", "1 ชม.ที่แล้ว")] },
  { id: "m4", name: "ตลาดพันธุ์ไม้และไม้ด่าง", cat: "plant", zone: "โซนตลาดนัดต้นไม้", booth: "P15", price: "฿50–3,500", hours: "08:00–20:00", featured: true, ...toLL(165, 390),
    desc: "รวมไม้ด่าง ไม้ใบ และกล้าไม้ผลจากเกษตรกรกว่า 40 ราย", itemsLabel: "สินค้าแนะนำ", items: ["มอนสเตอร่าด่าง", "บอนสี", "กล้าไม้ผลเสียบยอด"],
    tags: ["#ไม้ด่าง", "#บอนสี", "#มอนสเตอร่า", "#กล้าไม้ผล"], rating: { avg: 4.7, count: 142 },
    reviews: [R("กิ่ง", 5, "บอนสีเยอะมาก มีให้เลือกทุกงบ", "45 นาทีที่แล้ว"), R("เบียร์", 5, "ไม้ด่างสวย แม่ค้าแนะนำวิธีเลี้ยงละเอียด", "2 ชม.ที่แล้ว"), R("ปู", 4, "แนะนำพกถุงผ้าหรือรถเข็นมาใส่ต้นไม้", "เมื่อวาน")] },
  { id: "m5", name: "ปุ๋ยอินทรีย์และวัสดุปลูก", cat: "plant", zone: "โซนตลาดนัดต้นไม้", booth: "P02", price: "฿35–200", hours: "08:00–20:00", ...toLL(240, 500),
    desc: "ปุ๋ยหมักและดินผสมสูตรจากคณะเกษตร พร้อมคำแนะนำการปลูก", itemsLabel: "สินค้าแนะนำ", items: ["ปุ๋ยมูลไส้เดือน", "ดินผสมพร้อมปลูก", "เมล็ดพันธุ์ผัก มก."],
    tags: ["#ปุ๋ยมูลไส้เดือน", "#ดินปลูก", "#เมล็ดพันธุ์ผัก"], rating: { avg: 4.6, count: 41 },
    reviews: [R("ลุงชัย", 5, "ปุ๋ยไส้เดือนใช้ดี มีอาจารย์ให้คำแนะนำ", "1 ชม.ที่แล้ว"), R("ส้ม", 4, "ดินผสมถุงใหญ่ คุ้มราคา", "4 ชม.ที่แล้ว")] },
  { id: "m6", name: "คลินิกและนิทรรศการสัตว์เลี้ยง", cat: "pets", zone: "โซนสัตวแพทย์ คณะสัตวแพทยศาสตร์", booth: "V01", price: "ฟรี – ฿300", hours: "09:00–17:00", ...toLL(560, 165),
    desc: "ตรวจสุขภาพสัตว์เลี้ยงโดยทีมสัตวแพทย์ และนิทรรศการสัตว์แปลก", itemsLabel: "บริการแนะนำ", items: ["ตรวจสุขภาพสุนัข-แมว", "ฉีดวัคซีนพิษสุนัขบ้า", "นิทรรศการสัตว์แปลก"],
    tags: ["#ฉีดวัคซีน", "#ตรวจสุขภาพสัตว์", "#สัตว์แปลก"], rating: { avg: 4.8, count: 73 },
    reviews: [R("หมิว", 5, "คุณหมอใจดี ตรวจละเอียด", "1 ชม.ที่แล้ว"), R("ต่อ", 4, "คิวฉีดวัคซีนยาวหน่อย ควรมาเช้า", "3 ชม.ที่แล้ว")] },
  { id: "m7", name: "ลานปศุสัตว์ โคนมและแพะ", cat: "pets", zone: "โซนปศุสัตว์", booth: "V06", price: "ฟรี • ป้อนนมลูกแพะ ฿20", hours: "09:00–17:00", ...toLL(835, 175),
    desc: "ชมการรีดนมวัวและป้อนนมลูกแพะ พร้อมซุ้มโยเกิร์ตนมแพะ", itemsLabel: "กิจกรรมแนะนำ", items: ["ป้อนนมลูกแพะ", "ชมการรีดนมวัว", "โยเกิร์ตนมแพะ"],
    tags: ["#ป้อนนมแพะ", "#โยเกิร์ตนมแพะ", "#ถ่ายรูปกับลูกวัว"], rating: { avg: 4.9, count: 97 },
    reviews: [R("แม่น้องข้าว", 5, "ลูกชอบมาก ได้ป้อนนมลูกแพะ", "40 นาทีที่แล้ว"), R("ปาล์ม", 5, "โยเกิร์ตนมแพะอร่อยกว่าที่คิด", "2 ชม.ที่แล้ว")] },
];

// University facilities: always shown, never come from the sheet, never reviewed
const UTILITY_PINS = [
  { id: "u-view", name: "จุดชมวิวสระพระพิรุณ", cat: "view", zone: "โซนริมสระพระพิรุณ", price: "ฟรี", hours: "ตลอดเวลาจัดงาน", ...toLL(421, 352),
    desc: "ท่าน้ำไม้ริมสระ มุมถ่ายรูปยอดนิยมช่วงพระอาทิตย์ตก", itemsLabel: "ไฮไลต์", items: ["มุมถ่ายรูปพระอาทิตย์ตก", "ท่าน้ำให้อาหารปลา", "ม้านั่งพักผ่อน"],
    tags: ["#จุดถ่ายรูป", "#พระอาทิตย์ตก", "#ให้อาหารปลา"] },
  { id: "u-wc1", name: "ห้องน้ำอาคารศูนย์เรียนรวม", cat: "wc", zone: "อาคารศูนย์เรียนรวม ชั้น 1", price: "ฟรี", hours: "07:00–22:00", ...toLL(210, 690),
    desc: "ห้องน้ำสะอาด มีห้องน้ำสำหรับผู้พิการและจุดเติมน้ำดื่ม", itemsLabel: "สิ่งอำนวยความสะดวก", items: ["ห้องน้ำชาย/หญิง", "ห้องน้ำผู้พิการ", "จุดเติมน้ำดื่ม"],
    tags: ["#ห้องน้ำ", "#ห้องน้ำผู้พิการ", "#น้ำดื่มฟรี"] },
  { id: "u-park1", name: "จุดจอดรถประตูชลประทาน", cat: "park", zone: "ลานจอดรถ ประตูชลประทาน", price: "รถยนต์ ฿20 • จักรยานยนต์ ฿10", hours: "06:00–23:00", ...toLL(315, 905),
    desc: "ลานจอดหลักใกล้ทางเข้า มีรถรางรับ-ส่งเข้าพื้นที่จัดงาน", itemsLabel: "สิ่งอำนวยความสะดวก", items: ["รถรางรับ-ส่งทุก 15 นาที", "ทางออกหลักของงาน", "ที่จอดผู้พิการ"],
    tags: ["#ที่จอดรถ", "#รถราง", "#ทางออก"] },
  { id: "u-aid1", name: "จุดปฐมพยาบาลกลาง", cat: "aid", zone: "ข้างเวทีกลาง", price: "ฟรี", hours: "ตลอดเวลาจัดงาน", ...toLL(755, 690),
    desc: "พยาบาลประจำจุดตลอดงาน และจุดประกาศหาคนหายหรือของหาย", itemsLabel: "บริการ", items: ["พยาบาลประจำจุด", "ยาสามัญประจำบ้าน", "ประกาศหาคนหาย/ของหาย"],
    tags: ["#ปฐมพยาบาล", "#ของหาย", "#คนหาย"] },
  { id: "u-trash1", name: "จุดคัดแยกขยะรีไซเคิล", cat: "aid", zone: "ลานหน้าอาคารศูนย์เรียนรวม", price: "ฟรี", hours: "ตลอดเวลาจัดงาน", ...toLL(405, 655),
    desc: "ช่วยกันแยกขยะให้งานสะอาด มีจุดล้างภาชนะสำหรับแก้วส่วนตัว", itemsLabel: "สิ่งอำนวยความสะดวก", items: ["ถังขยะแยก 4 ประเภท", "จุดล้างภาชนะ", "รับคืนแก้วมัดจำ"],
    tags: ["#แยกขยะ", "#ล้างแก้ว", "#ถังขยะ"] },
];

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const normQ = (q) => String(q || "").replace(/#/g, "").trim().toLowerCase();
const bare = (t) => String(t).replace(/#/g, "").toLowerCase();
const normalizeTags = (raw) =>
  (Array.isArray(raw) ? raw : String(raw || "").split(/[\s,，]+/))
    .map((t) => String(t).replace(/#/g, "").trim()).filter(Boolean).map((t) => "#" + t);
const zoneLine = (p) => (p.booth ? `${p.zone} ล็อก ${p.booth}` : p.zone);

function matchPin(p, qn, cat) {
  if (cat !== "all" && p.cat !== cat) return null;
  if (!qn) return { hit: "" };
  const tag = (p.tags || []).find((t) => bare(t).includes(qn));
  if (tag) return { hit: tag };
  const item = (p.items || []).find((t) => t.toLowerCase().includes(qn));
  if (item) return { hit: item };
  const hay = [p.name, p.zone, p.booth, CATS[p.cat].label, p.desc].join(" ").toLowerCase();
  return hay.includes(qn) ? { hit: "" } : null;
}

function distanceM(a, b) {
  const R0 = 6371000, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R0 * Math.asin(Math.sqrt(h));
}
function walkText(from, p) {
  if (!from) return null;
  const m = Math.max(10, Math.round((distanceM(from, p) * 1.25) / 10) * 10); // ×1.25 for real paths
  const min = Math.max(1, Math.round(m / 70)); // ~4.2 km/h
  return { m, text: m >= 1000 ? `เดิน ${min} นาที • ${(m / 1000).toFixed(1)} กม.` : `เดิน ${min} นาที • ${m} ม.` };
}

// RFC-4180-ish CSV parser (handles quotes, commas and newlines in fields)
function parseCSV(text) {
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.replace(/^﻿/, "").trim().toLowerCase());
  return rows.slice(1).filter((r) => r.some((v) => v.trim() !== "")).map((r) => {
    const o = {}; head.forEach((h, i) => { o[h] = r[i] ?? ""; }); return o;
  });
}
// Accepts http(s) image links; turns Google Drive share links into direct image links.
function normalizeImageUrl(raw) {
  const v = String(raw || "").trim();
  if (!v) return "";
  const drive = v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  if (drive) return `https://lh3.googleusercontent.com/d/${drive[1]}`;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

function rowToPin(r, i) {
  const lat = parseFloat(r.lat), lng = parseFloat(r.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const cat = normCat(r.category);
  const tags = normalizeTags(r.tags);
  const items = r.items ? String(r.items).split(/[,，]/).map((s) => s.trim()).filter(Boolean) : tags.map((t) => t.slice(1));
  return {
    id: String(r.id || "").trim() || `sheet-${i}`,
    name: String(r.name || "").trim() || "ร้านไม่มีชื่อ",
    cat, zone: String(r.zone || "").trim() || "พื้นที่จัดงาน",
    booth: String(r.booth || "").trim(), price: String(r.price || "").trim(), hours: String(r.hours || "").trim(),
    desc: String(r.note || "").trim(), items, tags,
    itemsLabel: cat === "food" ? "เมนูแนะนำ" : "สินค้า/บริการ",
    featured: /^(true|yes|y|1)$/i.test(String(r.featured || "").trim()),
    image: normalizeImageUrl(r.image ?? r.image_url ?? r.photo),
    lat, lng, reviews: [], rating: null,
  };
}

const lsGet = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

function markerHtml(p, { selected, hit, label, labelText }) {
  const c = CATS[p.cat];
  return `<div class="kf-pin${selected ? " kf-sel" : ""}">
${hit ? '<span class="kf-hit"></span>' : ""}${p.featured && !hit ? '<span class="kf-feat"></span>' : ""}
<span class="kf-tail" style="background:${c.color}"></span>
<span class="kf-head" style="background:${c.color};color:${c.ink}">${svgStr(PATHS[p.cat], 19)}</span>
${p.featured ? `<span class="kf-crown">${CROWN_SVG}</span>` : ""}
${label ? `<span class="kf-label">${esc(labelText)}</span>` : ""}
</div>`;
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap');
.kf-app{font-family:'IBM Plex Sans Thai',system-ui,sans-serif}
.kf-app .leaflet-container{font-family:inherit;background:#E3EDD8}
.leaflet-div-icon.kf-icon{background:transparent;border:0}
.kf-pin{position:relative;width:46px;height:52px;cursor:pointer;transform-origin:50% 100%;transition:transform .15s}
.kf-pin.kf-sel{transform:scale(1.22)}
.kf-head{position:absolute;left:3px;top:3px;width:40px;height:40px;border-radius:50%;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;box-sizing:border-box}
.kf-tail{position:absolute;left:16px;top:31px;width:14px;height:14px;transform:rotate(45deg);border-right:3px solid #fff;border-bottom:3px solid #fff;box-sizing:border-box}
.kf-feat,.kf-hit{position:absolute;left:3px;top:3px;width:40px;height:40px;border-radius:50%;box-sizing:border-box}
.kf-feat{border:3px solid #F59E0B;animation:kfRing 1.8s ease-out infinite}
.kf-hit{border:4px solid #2563EB;animation:kfRing 1.4s ease-out infinite}
.kf-crown{position:absolute;right:-5px;top:-7px;width:22px;height:22px;border-radius:50%;background:#FBBF24;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-sizing:border-box}
.kf-label{position:absolute;left:50%;top:54px;transform:translateX(-50%);white-space:nowrap;max-width:230px;overflow:hidden;text-overflow:ellipsis;background:#fff;color:#111827;font-size:12px;font-weight:600;padding:3px 9px;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.22)}
.kf-me{position:relative;width:24px;height:24px}
.kf-me-pulse{position:absolute;inset:0;border-radius:50%;background:rgba(37,99,235,.45);animation:kfMe 2s ease-out infinite}
.kf-me-dot{position:absolute;inset:0;border-radius:50%;background:#2563EB;border:4px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);box-sizing:border-box}
@keyframes kfRing{0%{transform:scale(.95);opacity:.85}100%{transform:scale(1.8);opacity:0}}
@keyframes kfMe{0%{transform:scale(1);opacity:.6}100%{transform:scale(3.4);opacity:0}}
@keyframes kfUp{from{transform:translateY(24px);opacity:.3}to{transform:none;opacity:1}}
.kf-up{animation:kfUp .25s cubic-bezier(.2,.8,.2,1)}
.kf-noscroll{scrollbar-width:none}.kf-noscroll::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion: reduce){.kf-feat,.kf-hit,.kf-me-pulse,.kf-up{animation:none}}
`;

// ---------------------------------------------------------------------
// App
// ---------------------------------------------------------------------
export default function App() {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);
  const meRef = useRef({ marker: null, circle: null });
  const watchRef = useRef(null);
  const followNextFix = useRef(false);
  const placingRef = useRef(false);
  const toastTimer = useRef(null);
  const firstFilter = useRef(true);

  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [view, setView] = useState("map");
  const [selId, setSelId] = useState(null);
  const [zoom, setZoom] = useState(START_ZOOM);
  const [userPos, setUserPos] = useState(null);
  const [locating, setLocating] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [center, setCenter] = useState({ lat: CENTER[0], lng: CENTER[1] });
  const [placeAt, setPlaceAt] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ name: "", category: "food", zone: "", tags: "", note: "", website: "" });
  const [formErr, setFormErr] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [userReviews, setUserReviews] = useState(() => lsGet(LS_REVIEWS, {}));
  const [drafts, setDrafts] = useState({});

  const showToast = useCallback((t) => {
    clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  // ---------- data loading (Google Sheet CSV → approved stalls) ----------
  const loadStalls = useCallback(async (quiet) => {
    if (GOOGLE_SHEET_CSV_URL === PLACEHOLDER_CSV) {
      setPins([...MOCK_STALLS, ...UTILITY_PINS]);
      setLoading(false);
      return;
    }
    try {
      const sep = GOOGLE_SHEET_CSV_URL.includes("?") ? "&" : "?";
      const res = await fetch(`${GOOGLE_SHEET_CSV_URL}${sep}_t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = parseCSV(await res.text());
      const approved = rows
        .filter((r) => String(r.status ?? "").trim() === "Approved")
        .map(rowToPin).filter(Boolean);
      setPins([...approved, ...UTILITY_PINS]);
    } catch (err) {
      console.error("[KasetFair] โหลด CSV ไม่สำเร็จ:", err);
      if (!quiet) {
        setPins((prev) => (prev.length ? prev : [...MOCK_STALLS, ...UTILITY_PINS]));
        showToast("โหลดข้อมูลร้านไม่สำเร็จ แสดงข้อมูลตัวอย่างแทน");
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadStalls(false);
    const t = setInterval(() => loadStalls(true), REFRESH_MS);
    return () => clearInterval(t);
  }, [loadStalls]);

  // ---------- map init ----------
  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current, { center: CENTER, zoom: START_ZOOM, zoomControl: false, maxZoom: 19, minZoom: 13 });
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    map.on("zoomend", () => setZoom(map.getZoom()));
    map.on("move", () => { if (placingRef.current) { const c = map.getCenter(); setCenter({ lat: c.lat, lng: c.lng }); } });
    map.on("click", () => { if (!placingRef.current) setSelId(null); });
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => { clearTimeout(t); map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => () => {
    if (watchRef.current != null && navigator.geolocation) navigator.geolocation.clearWatch(watchRef.current);
    clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => { placingRef.current = placing; }, [placing]);

  // ---------- filtering ----------
  const qn = normQ(q);
  const matches = useMemo(() => {
    const out = [];
    pins.forEach((p) => { const m = matchPin(p, qn, cat); if (m) out.push({ p, hit: m.hit }); });
    return out;
  }, [pins, qn, cat]);

  // ---------- markers ----------
  useEffect(() => {
    const layer = markersRef.current;
    if (!layer) return;
    layer.clearLayers();
    const showLabels = zoom >= 18;
    matches.forEach(({ p, hit }) => {
      const selected = selId === p.id;
      const isHit = !!qn;
      const icon = L.divIcon({
        className: "kf-icon",
        html: markerHtml(p, { selected, hit: isHit, label: showLabels || selected || isHit, labelText: hit ? `${p.name} · ${hit}` : p.name }),
        iconSize: [46, 52], iconAnchor: [23, 52],
      });
      const mk = L.marker([p.lat, p.lng], {
        icon, keyboard: true, title: `${p.name} – ${CATS[p.cat].label}`, alt: p.name,
        zIndexOffset: selected ? 3000 : isHit ? 2000 : p.featured ? 1000 : 0,
      });
      mk.on("click", () => { if (!placingRef.current) selectPin(p); });
      mk.addTo(layer);
    });
    // selectPin is stable enough (only uses refs + setters)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, selId, zoom, qn]);

  // ---------- my location ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userPos) return;
    const ll = [userPos.lat, userPos.lng];
    const me = meRef.current;
    if (!me.marker) {
      me.circle = L.circle(ll, { radius: userPos.acc || 20, color: "#2563EB", weight: 1, fillColor: "#3B82F6", fillOpacity: 0.12, interactive: false }).addTo(map);
      me.marker = L.marker(ll, {
        icon: L.divIcon({ className: "kf-icon", html: '<div class="kf-me"><span class="kf-me-pulse"></span><span class="kf-me-dot"></span></div>', iconSize: [24, 24], iconAnchor: [12, 12] }),
        interactive: false, keyboard: false, zIndexOffset: 4000,
      }).addTo(map);
    } else {
      me.marker.setLatLng(ll);
      me.circle.setLatLng(ll).setRadius(userPos.acc || 20);
    }
  }, [userPos]);

  const locate = () => {
    const map = mapRef.current;
    if (!navigator.geolocation) { showToast("เบราว์เซอร์นี้ไม่รองรับการระบุตำแหน่ง"); return; }
    if (typeof window !== "undefined" && window.isSecureContext === false) { showToast("ต้องเปิดเว็บผ่าน HTTPS เพื่อใช้ตำแหน่งของฉัน"); return; }
    if (userPos && map) { map.flyTo([userPos.lat, userPos.lng], Math.max(map.getZoom(), 18), { duration: 0.6 }); }
    if (watchRef.current != null) return;
    setLocating(true);
    followNextFix.current = !userPos;
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
        setUserPos(p);
        setLocating(false);
        if (followNextFix.current && mapRef.current) {
          followNextFix.current = false;
          mapRef.current.flyTo([p.lat, p.lng], 18, { duration: 0.7 });
          if (distanceM(p, { lat: CENTER[0], lng: CENTER[1] }) > 3000) showToast("ดูเหมือนคุณยังไม่ได้อยู่ในบริเวณงาน");
        }
      },
      (err) => {
        setLocating(false);
        if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
        watchRef.current = null;
        showToast(err.code === 1 ? "กรุณาอนุญาตการเข้าถึงตำแหน่งในเบราว์เซอร์" : "หาตำแหน่งไม่ได้ ลองอีกครั้งในที่โล่ง");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  // ---------- camera helpers ----------
  function selectPin(p) {
    const map = mapRef.current;
    setSelId(p.id);
    setView("map");
    if (!map) return;
    const z = Math.max(map.getZoom(), 17);
    const h = map.getSize().y;
    // place the pin ~140px from the top so the bottom sheet does not hide it
    const target = map.unproject(map.project([p.lat, p.lng], z).add([0, h / 2 - 140]), z);
    map.flyTo(target, z, { duration: 0.5 });
  }
  const fitTo = useCallback((list) => {
    const map = mapRef.current;
    if (!map || !list.length) return;
    if (list.length === 1) { map.flyTo([list[0].lat, list[0].lng], 18, { duration: 0.5 }); return; }
    map.flyToBounds(L.latLngBounds(list.map((p) => [p.lat, p.lng])), {
      paddingTopLeft: [48, 48], paddingBottomRight: [72, 120], maxZoom: 18, duration: 0.5,
    });
  }, []);

  // fit the map to search / category results (debounced)
  useEffect(() => {
    if (firstFilter.current) { firstFilter.current = false; return; }
    const t = setTimeout(() => {
      if (!qn && cat === "all") { mapRef.current?.flyTo(CENTER, START_ZOOM, { duration: 0.5 }); return; }
      fitTo(matches.map((m) => m.p));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qn, cat]);

  const searchTag = (tag) => { setCat("all"); setQ(tag); setSelId(null); setView("map"); showToast(`แสดงร้านที่มี ${tag}`); };
  const zoomBy = (d) => mapRef.current?.setZoom(mapRef.current.getZoom() + d);
  const fitAll = () => fitTo(pins);

  // ---------- pin dropper ----------
  const startPlacing = () => {
    const map = mapRef.current;
    setSelId(null); setView("map"); setFormErr("");
    setPlacing(true); placingRef.current = true;
    if (map) {
      const c = map.getCenter(); setCenter({ lat: c.lat, lng: c.lng });
      if (map.getZoom() < 17) map.setZoom(17);
    }
  };
  const confirmPlace = () => {
    const c = mapRef.current?.getCenter();
    if (!c) return;
    setPlaceAt({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) });
    setPlacing(false);
    setFormOpen(true);
  };
  const rePlace = () => { setFormOpen(false); setPlacing(true); placingRef.current = true; };
  const closeForm = () => { setFormOpen(false); setPlaceAt(null); };

  const submitStall = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!form.name.trim()) { setFormErr("กรุณาใส่ชื่อร้านหรือสถานที่"); return; }
    if (!placeAt) { setFormErr("กรุณาเลือกตำแหน่งบนแผนที่ก่อน"); return; }
    // honeypot: bots fill hidden fields; pretend success and drop it
    if (form.website) { setFormOpen(false); setConfirmOpen(true); return; }
    const now = Date.now();
    const log = lsGet(LS_SUBMITS, []).filter((t) => now - t < SUBMIT_WINDOW_MS);
    if (log.length >= SUBMIT_LIMIT) {
      const waitMin = Math.ceil((SUBMIT_WINDOW_MS - (now - Math.min(...log))) / 60000);
      setFormErr(`ส่งได้สูงสุด ${SUBMIT_LIMIT} ครั้งต่อชั่วโมง กรุณาลองใหม่ในอีก ${waitMin} นาที`);
      return;
    }
    const payload = {
      name: form.name.trim().slice(0, 80),
      category: form.category,
      zone: form.zone.trim().slice(0, 80),
      lat: placeAt.lat,
      lng: placeAt.lng,
      tags: normalizeTags(form.tags).slice(0, 10).join(" "),
      note: form.note.trim().slice(0, 300),
    };
    setSending(true); setFormErr("");
    try {
      if (GOOGLE_APPS_SCRIPT_URL === PLACEHOLDER_GAS) {
        console.info("[KasetFair] demo mode – would POST:", payload);
        await new Promise((r) => setTimeout(r, 700));
      } else {
        // no-cors: the response is opaque, so success means "the request left the browser"
        await fetch(GOOGLE_APPS_SCRIPT_URL, {
          method: "POST", mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });
      }
      lsSet(LS_SUBMITS, [...log, now]);
      setFormOpen(false); setPlaceAt(null);
      setForm({ name: "", category: "food", zone: "", tags: "", note: "", website: "" });
      setConfirmOpen(true);
    } catch (err) {
      console.error(err);
      setFormErr("ส่งข้อมูลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง");
    } finally {
      setSending(false);
    }
  };

  // ---------- reviews (saved on this device only) ----------
  const ratingOf = (p) => {
    const mine = userReviews[p.id] || [];
    const base = p.rating || { avg: 0, count: 0 };
    const count = base.count + mine.length;
    if (!count) return null;
    const sum = base.avg * base.count + mine.reduce((a, r) => a + r.stars, 0);
    return { avg: (sum / count).toFixed(1), count };
  };
  const draftOf = (id) => drafts[id] || { stars: 0, text: "", err: "" };
  const setDraft = (id, patch) => setDrafts((d) => ({ ...d, [id]: { ...draftOf(id), ...patch } }));
  const postReview = (id, e) => {
    e.preventDefault();
    const d = draftOf(id);
    if (!d.stars) { setDraft(id, { err: "แตะดาวเพื่อให้คะแนนก่อนนะ" }); return; }
    if (!d.text.trim()) { setDraft(id, { err: "เขียนรีวิวสั้น ๆ สักประโยค" }); return; }
    const next = { ...userReviews, [id]: [R("คุณ", d.stars, d.text.trim().slice(0, 120), "เมื่อสักครู่"), ...(userReviews[id] || [])] };
    setUserReviews(next); lsSet(LS_REVIEWS, next);
    setDrafts((x) => ({ ...x, [id]: { stars: 0, text: "", err: "" } }));
    showToast("โพสต์รีวิวแล้ว ขอบคุณที่แบ่งปัน!");
  };

  // ---------- actions ----------
  const openDirections = (p) =>
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking`, "_blank", "noopener,noreferrer");
  const sharePin = async (p) => {
    const url = `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
    try {
      if (navigator.share) { await navigator.share({ title: p.name, text: `${p.name} – งานเกษตรแฟร์ กำแพงแสน`, url }); return; }
      await navigator.clipboard.writeText(url);
      showToast("คัดลอกลิงก์พิกัดแล้ว!");
    } catch (err) {
      if (err && err.name === "AbortError") return; // user closed the share sheet
      showToast("คัดลอกลิงก์พิกัดแล้ว!");
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (confirmOpen) setConfirmOpen(false);
      else if (formOpen) closeForm();
      else if (placing) setPlacing(false);
      else setSelId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmOpen, formOpen, placing]);

  // ---------- derived ----------
  const sel = selId ? pins.find((p) => p.id === selId) : null;
  const sheetOpen = !!sel && view === "map" && !placing;
  const list = useMemo(() => {
    const arr = matches.map((m) => ({ ...m, walk: walkText(userPos, m.p) }));
    return arr.sort((a, b) =>
      (b.p.featured ? 1 : 0) - (a.p.featured ? 1 : 0) ||
      (a.walk && b.walk ? a.walk.m - b.walk.m : a.p.name.localeCompare(b.p.name, "th")));
  }, [matches, userPos]);

  const isMap = view === "map";
  const showResult = isMap && !!q.trim() && !sheetOpen && !placing;

  // ---------------------------------------------------------------
  return (
    <div className="kf-app min-h-[100dvh] w-full bg-neutral-200 flex justify-center">
      <style>{CSS}</style>
      <div className="relative w-full max-w-[430px] h-[100dvh] overflow-hidden bg-[#E3EDD8] text-gray-900 shadow-2xl">

        {/* MAP */}
        <div ref={mapEl} className="absolute left-0 right-0" style={{ top: HEADER_H, bottom: NAV_H, zIndex: 0 }}
          aria-label="แผนที่งานเกษตรแฟร์ กำแพงแสน" role="region" />

        {loading && (
          <div className="absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium shadow-lg" style={{ top: HEADER_H + 12 }}>
            <Loader2 size={16} className="animate-spin text-emerald-700" /> กำลังโหลดร้านค้า…
          </div>
        )}

        {/* LIST VIEW */}
        {view === "list" && (
          <div className="absolute left-0 right-0 z-20 overflow-y-auto bg-[#F3F6F4] px-3.5 pt-3.5 pb-6 flex flex-col gap-2.5" style={{ top: HEADER_H, bottom: NAV_H }}>
            <div className="flex items-baseline justify-between px-0.5">
              <h2 className="m-0 text-lg font-bold">รายชื่อร้านและจุดบริการ</h2>
              <span className="text-[13px] text-gray-600">พบ {matches.length} รายการ</span>
            </div>
            <p className="m-0 px-0.5 text-xs text-gray-600">
              ร้านแนะนำแสดงก่อน{userPos ? " ตามด้วยระยะเดินจากตำแหน่งของคุณ" : " · กดตำแหน่งของฉันเพื่อเรียงตามระยะทาง"}
            </p>
            {matches.length === 0 && (
              <div className="rounded-2xl bg-white px-4 py-7 text-center text-sm text-gray-600">ไม่พบร้านที่ขายเมนูหรือสินค้านี้ ลองคำอื่น เช่น “ไส้กรอก” หรือ “บอนสี”</div>
            )}
            {list.map(({ p, hit, walk }) => {
              const c = CATS[p.cat]; const rt = ratingOf(p); const Icon = c.Icon;
              return (
                <button key={p.id} type="button" onClick={() => selectPin(p)}
                  className="flex w-full items-start gap-3 rounded-2xl border-[1.5px] p-3 text-left"
                  style={p.featured ? { borderColor: "#F59E0B", background: "#FFFBEB" } : { borderColor: "#E5E7EB", background: "#FFFFFF" }}>
                  <span className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-[14px]" style={{ background: c.color, color: c.ink }}><Icon size={24} /></span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {p.featured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-amber-950"><CrownIcon />ร้านแนะนำ</span>}
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: c.tint, color: c.dark }}>{c.label}</span>
                    </span>
                    <span className="text-base font-bold leading-snug">{p.name}</span>
                    <span className="text-[13px] text-gray-600">{zoneLine(p)}{p.price ? ` · ${p.price}` : ""}</span>
                    {hit && <span className="self-start rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-900">มี {hit}</span>}
                    {!!p.tags?.length && <span className="text-xs font-semibold text-emerald-800">{p.tags.slice(0, 3).join(" ")}</span>}
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      {c.vendor ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-800">
                          <Star size={14} fill={STAR_ON} color="#EAB308" />{rt ? `${rt.avg} · ${rt.count} รีวิว` : "ยังไม่มีรีวิว"}
                        </span>
                      ) : <span className="text-xs font-semibold text-gray-600">จุดบริการของงาน</span>}
                      {walk && <span className="text-xs font-semibold text-emerald-900">{walk.text}</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* HEADER (solid, 156px) */}
        <header className="absolute left-0 right-0 top-0 z-30 flex flex-col gap-2 border-b border-gray-200 bg-white pt-3 shadow-[0_2px_10px_rgba(0,0,0,0.06)]" style={{ height: HEADER_H }}>
          <div className="flex items-center gap-2 px-4">
            <span className="flex h-[30px] w-[30px] items-center justify-center rounded-[9px] bg-[#006633] text-white"><Leaf size={18} /></span>
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-bold text-emerald-950">แผนที่งานเกษตรแฟร์ กำแพงแสน</span>
              <span className="text-[11px] text-gray-600">ม.เกษตรฯ วิทยาเขตกำแพงแสน · Kaset Fair KPS Map</span>
            </span>
          </div>
          <label className="mx-3 flex h-[46px] items-center gap-2 rounded-xl border-[1.5px] border-gray-200 bg-gray-100 pl-3 pr-1.5 text-gray-600">
            <Search size={20} aria-hidden="true" />
            <input type="text" value={q} onChange={(e) => { setQ(e.target.value); setSelId(null); }} aria-label="ค้นหา"
              placeholder="ค้นหาร้านค้า, เมนู, โซนงาน, ห้องน้ำ..." className="h-[42px] min-w-0 flex-1 border-0 bg-transparent text-[15px] text-gray-900 outline-none placeholder:text-gray-500" />
            {q && (
              <button type="button" aria-label="ล้างคำค้นหา" onClick={() => setQ("")} className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-gray-200 text-gray-700"><X size={16} /></button>
            )}
          </label>
          <div className="kf-noscroll flex gap-2 overflow-x-auto px-3 pb-2.5 pt-0.5">
            {CHIPS.map(([k, label, Icon]) => {
              const active = cat === k; const c = CATS[k];
              return (
                <button key={k} type="button" aria-pressed={active} onClick={() => { setCat(k); setSelId(null); }}
                  className="inline-flex h-10 flex-none items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] px-3.5 text-[13px] font-semibold"
                  style={active ? { background: "#006633", color: "#fff", borderColor: "#006633" } : { background: "#fff", color: "#1F2937", borderColor: "#D1D5DB" }}>
                  <span className="inline-flex" style={{ color: active ? "#fff" : c ? c.dark : "#006633" }}><Icon size={16} /></span>{label}
                </button>
              );
            })}
          </div>
        </header>

        {/* MAP CONTROLS */}
        {isMap && !sheetOpen && (
          <div className="absolute right-3 z-20 flex flex-col gap-2" style={{ top: HEADER_H + 12 }}>
            <div className="flex flex-col overflow-hidden rounded-[14px] bg-white shadow-lg">
              <button type="button" aria-label="ซูมเข้า" onClick={() => zoomBy(1)} className="flex h-12 w-12 items-center justify-center"><Plus size={22} /></button>
              <span className="h-px bg-gray-200" />
              <button type="button" aria-label="ซูมออก" onClick={() => zoomBy(-1)} className="flex h-12 w-12 items-center justify-center"><Minus size={22} /></button>
              <span className="h-px bg-gray-200" />
              <button type="button" aria-label="ดูหมุดทั้งหมด" onClick={fitAll} className="flex h-12 w-12 items-center justify-center"><Maximize size={20} /></button>
            </div>
            <button type="button" aria-label="ตำแหน่งของฉัน" onClick={locate} className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-white text-blue-600 shadow-lg">
              {locating ? <Loader2 size={22} className="animate-spin" /> : <LocateFixed size={22} />}
            </button>
          </div>
        )}

        {/* PIN DROPPER CROSSHAIR (fixed at the map centre) */}
        {placing && (
          <div aria-hidden="true" className="pointer-events-none absolute left-0 right-0 z-20" style={{ top: HEADER_H, bottom: NAV_H }}>
            <div className="absolute left-1/2 top-1/2 h-0 w-0">
              <span className="absolute -left-[9px] -top-1 h-2 w-[18px] rounded-full bg-black/30" />
              <span className="absolute -left-[30px] -top-px h-0.5 w-[60px] bg-gray-900/55" />
              <span className="absolute -left-px -top-[30px] h-[60px] w-0.5 bg-gray-900/55" />
              <span className="absolute -left-[7px] -top-[19px] h-3.5 w-3.5 rotate-45 border-b-[3px] border-r-[3px] border-white bg-amber-500" />
              <span className="absolute -left-[23px] -top-[60px] flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-white bg-amber-500 text-amber-950 shadow-xl"><Plus size={22} strokeWidth={2.8} /></span>
            </div>
          </div>
        )}

        {/* BOTTOM STRIP: search result / pin dropper bar */}
        <div className="absolute left-3 right-3 z-30 flex flex-col gap-2" style={{ bottom: NAV_H + 12 }}>
          {showResult && (
            <div role="status" className="flex items-center gap-2.5 rounded-2xl bg-white py-2 pl-3.5 pr-2 shadow-lg">
              <Search size={18} className="flex-none text-blue-600" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm leading-snug">
                {matches.length ? <>พบ <b>{matches.length} รายการ</b> ที่ตรงกับ “{q.trim()}”</> : <>ไม่พบร้านที่มี “{q.trim()}” ลองคำอื่นดูนะ</>}
              </span>
              {!!matches.length && (
                <button type="button" onClick={() => { setView("list"); setSelId(null); }} className="h-10 flex-none rounded-xl bg-[#006633] px-3.5 text-[13px] font-bold text-white">ดูรายชื่อ</button>
              )}
              <button type="button" aria-label="ล้างคำค้นหา" onClick={() => setQ("")} className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gray-100 text-gray-700"><X size={16} /></button>
            </div>
          )}
          {placing && (
            <div role="region" aria-label="เลือกตำแหน่งร้าน" className="kf-up flex flex-col gap-2.5 rounded-[18px] bg-white p-3 shadow-xl">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Crosshair size={20} /></span>
                <span className="flex min-w-0 flex-1 flex-col leading-snug">
                  <span className="text-[15px] font-bold">เลื่อนแผนที่เพื่อเล็งจุดที่ตั้งร้านค้า</span>
                  <span className="text-xs tabular-nums text-gray-600">พิกัด: {center.lat.toFixed(6)}, {center.lng.toFixed(6)}</span>
                </span>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPlacing(false)} className="h-12 flex-1 rounded-xl border-[1.5px] border-gray-300 bg-white text-sm font-bold">ยกเลิก</button>
                <button type="button" onClick={confirmPlace} className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-[#006633] text-[15px] font-bold text-white"><Check size={18} strokeWidth={2.6} />ยืนยันตำแหน่งนี้</button>
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM SHEET */}
        <section role="dialog" aria-label="รายละเอียดสถานที่" aria-hidden={!sheetOpen}
          className="absolute left-0 right-0 z-40 flex max-h-[min(470px,62dvh)] flex-col rounded-t-3xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-out"
          style={{ bottom: NAV_H, transform: sheetOpen ? "translateY(0)" : "translateY(calc(100% + 90px))" }}>
          {sel && <SheetBody key={sel.id} p={sel} {...{ userPos, qn, searchTag, ratingOf, userReviews, draftOf, setDraft, postReview, openDirections, sharePin }} onClose={() => setSelId(null)} />}
        </section>

        {/* BOTTOM NAV */}
        <nav aria-label="เมนูหลัก" className="absolute bottom-0 left-0 right-0 z-50 grid grid-cols-3 items-center border-t border-gray-200 bg-white px-2 pb-1.5" style={{ height: NAV_H }}>
          <NavTab active={isMap} onClick={() => setView("map")} icon={<MapIcon size={22} />} label="แผนที่" />
          <div className="flex justify-center">
            <button type="button" onClick={startPlacing} className="flex h-12 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500 px-4 text-[13px] font-bold text-amber-950 shadow-[0_4px_12px_rgba(245,158,11,0.45)]">
              <Plus size={18} strokeWidth={2.6} />ปักหมุดร้านเพิ่ม
            </button>
          </div>
          <NavTab active={view === "list"} onClick={() => { setView("list"); setSelId(null); setPlacing(false); }} icon={<List size={22} />} label="รายชื่อร้าน" />
        </nav>

        {/* TOAST */}
        {toast && (
          <div role="status" className="kf-up absolute left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-gray-900 px-[18px] py-3 text-sm font-semibold text-white shadow-xl" style={{ top: HEADER_H + 12 }}>
            <Check size={18} strokeWidth={2.8} className="text-green-400" />{toast}
          </div>
        )}

        {/* SUBMIT FORM */}
        {formOpen && (
          <div className="absolute inset-0 z-[80] flex items-end bg-gray-900/55">
            <form onSubmit={submitStall} role="dialog" aria-label="ปักหมุดร้านเพิ่ม" className="kf-up flex max-h-[92%] w-full flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-white px-[18px] pb-6 pt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="m-0 text-xl font-bold">ปักหมุดร้านเพิ่ม</h2>
                  <p className="m-0 text-[13px] leading-relaxed text-gray-600">กรอกรายละเอียดร้านที่ตำแหน่งที่คุณเล็งไว้ แอดมินจะตรวจสอบก่อนแสดงบนแผนที่</p>
                </div>
                <button type="button" aria-label="ปิดฟอร์ม" onClick={closeForm} className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gray-100"><X size={18} /></button>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 pl-3 pr-2.5 text-emerald-950">
                <MapPin size={18} className="flex-none" />
                <span className="min-w-0 flex-1 text-[13px] leading-snug">ตำแหน่งที่เลือก<br /><b className="tabular-nums">{placeAt?.lat.toFixed(6)}, {placeAt?.lng.toFixed(6)}</b></span>
                <button type="button" onClick={rePlace} className="h-10 flex-none rounded-[10px] border-[1.5px] border-emerald-600 bg-white px-3 text-[13px] font-bold text-emerald-800">เปลี่ยนตำแหน่ง</button>
              </div>
              <Field label="ชื่อร้าน / สถานที่ *">
                <input type="text" required maxLength={80} value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setFormErr(""); }} placeholder="เช่น ข้าวหลามหนองมนเจ้าเก่า" className={INPUT} />
              </Field>
              <Field label="หมวดหมู่">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={INPUT}>
                  {Object.entries(CATS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="โซน / เลขล็อก (ถ้ามี)">
                <input type="text" maxLength={80} value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} placeholder="เช่น โซนอาหารและของกิน ล็อก F20" className={INPUT} />
              </Field>
              <Field label="แฮชแท็กเมนู / สินค้า">
                <input type="text" maxLength={200} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="เช่น #ข้าวหลาม #ขนมจาก (เว้นวรรคหรือจุลภาคคั่น)" className={INPUT} />
              </Field>
              <Field label="หมายเหตุ">
                <textarea rows={3} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="เช่น อยู่ติดซุ้มน้ำผลไม้ เปิดเฉพาะช่วงเย็น" className="w-full resize-none rounded-xl border-[1.5px] border-gray-300 px-3.5 py-2.5 text-[15px] leading-relaxed" />
              </Field>
              {/* honeypot (hidden from people) */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })} className="absolute -left-[9999px] h-px w-px opacity-0" />
              {formErr && <p role="alert" className="m-0 flex items-center gap-1.5 text-[13px] font-semibold text-red-700"><AlertCircle size={16} />{formErr}</p>}
              <div className="flex gap-2.5">
                <button type="button" onClick={closeForm} className="h-[52px] flex-1 rounded-[14px] border-[1.5px] border-gray-300 bg-white text-[15px] font-bold">ยกเลิก</button>
                <button type="submit" disabled={sending} className="flex h-[52px] flex-[2] items-center justify-center gap-2 rounded-[14px] bg-[#006633] text-[15px] font-bold text-white disabled:opacity-70">
                  {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}{sending ? "กำลังส่ง…" : "ส่งข้อมูลร้าน"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SUBMIT CONFIRMATION */}
        {confirmOpen && (
          <div className="absolute inset-0 z-[90] flex items-center justify-center bg-gray-900/55 p-6">
            <div role="alertdialog" aria-labelledby="kf-ok-title" className="kf-up flex w-full max-w-[360px] flex-col items-center gap-3 rounded-3xl bg-white p-6 text-center shadow-2xl">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check size={30} strokeWidth={2.8} /></span>
              <h2 id="kf-ok-title" className="m-0 text-lg font-bold">ส่งข้อมูลเรียบร้อย!</h2>
              <p className="m-0 text-[15px] leading-relaxed text-gray-700">ส่งข้อมูลเรียบร้อย! หมุดร้านของคุณจะแสดงบนแผนที่หลังจากแอดมินตรวจสอบภายใน 15 นาที</p>
              <button type="button" autoFocus onClick={() => setConfirmOpen(false)} className="mt-1 h-12 w-full rounded-[14px] bg-[#006633] text-[15px] font-bold text-white">ตกลง</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------
const INPUT = "h-12 w-full rounded-xl border-[1.5px] border-gray-300 bg-white px-3.5 text-[15px] text-gray-900";

function Field({ label, children }) {
  return <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gray-700">{label}{children}</label>;
}

function NavTab({ active, onClick, icon, label }) {
  return (
    <button type="button" aria-current={active ? "page" : undefined} onClick={onClick}
      className="relative flex h-16 flex-col items-center justify-center gap-[3px] text-xs font-bold" style={{ color: active ? "#006633" : "#4B5563" }}>
      <span className="absolute top-0 h-[3px] w-9 rounded-sm" style={{ background: active ? "#006633" : "transparent" }} />
      {icon}{label}
    </button>
  );
}

function Stars({ n, size = 12 }) {
  return (
    <span role="img" aria-label={`${n} จาก 5 ดาว`} className="inline-flex gap-px">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} fill={i <= n ? STAR_ON : STAR_OFF} color={i <= n ? STAR_ON : STAR_OFF} aria-hidden="true" />)}
    </span>
  );
}

function SheetBody({ p, userPos, qn, searchTag, ratingOf, userReviews, draftOf, setDraft, postReview, openDirections, sharePin, onClose }) {
  const c = CATS[p.cat]; const Icon = c.Icon;
  const walk = walkText(userPos, p);
  const rt = ratingOf(p);
  const reviews = [...(userReviews[p.id] || []), ...(p.reviews || [])].slice(0, 3);
  const d = draftOf(p.id);
  const [imgFailed, setImgFailed] = useState(false);
  const showPhoto = !!p.image && !imgFailed;
  return (
    <>
      <div className="flex justify-center pb-0.5 pt-2">
        <button type="button" aria-label="ปิดรายละเอียด" onClick={onClose} className="flex h-5 w-16 items-center justify-center"><span className="h-[5px] w-11 rounded bg-gray-300" /></button>
      </div>
      <div className="kf-noscroll flex flex-col gap-3 overflow-y-auto px-4 pb-4 pt-1">
        <div className="relative overflow-hidden rounded-2xl">
          {showPhoto ? (
            <img src={p.image} alt={`ภาพร้าน ${p.name}`} className="w-full h-36 object-cover" loading="lazy"
              referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
          ) : (
            <div className="flex h-[104px] items-center justify-center gap-3"
              style={{ backgroundColor: c.tint, backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.6) 0 10px, rgba(255,255,255,0) 10px 22px)" }}>
              <span className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-white shadow-md" style={{ background: c.color, color: c.ink }}><Icon size={26} /></span>
              <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-semibold text-gray-700">ภาพหน้าร้าน (ตัวอย่าง)</span>
            </div>
          )}
          <button type="button" aria-label="ปิด" onClick={onClose} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow"><X size={18} /></button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: c.tint, color: c.dark }}>{c.label}</span>
            {p.featured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-amber-950"><CrownIcon />ร้านแนะนำ</span>}
          </div>
          <h2 className="m-0 text-[21px] font-bold leading-snug">{p.name}</h2>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950"><MapPin size={16} />{zoneLine(p)}</div>
          {p.desc && <p className="m-0 text-sm leading-relaxed text-gray-700">{p.desc}</p>}
        </div>

        {(p.price || p.hours) && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2"><div className="text-xs text-gray-600">ช่วงราคา</div><div className="text-sm font-bold">{p.price || "–"}</div></div>
            <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2"><div className="flex items-center gap-1 text-xs text-gray-600"><Clock size={12} />เวลาเปิด</div><div className="text-sm font-bold">{p.hours || "–"}</div></div>
          </div>
        )}

        <div className="flex gap-2.5">
          <button type="button" onClick={() => openDirections(p)} className="flex min-h-14 flex-1 items-center justify-center gap-2.5 rounded-[14px] bg-[#006633] px-3 py-1.5 text-white">
            <Navigation size={20} />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-base font-bold">นำทาง</span>
              <span className="text-xs text-emerald-100">{walk ? walk.text : "เปิดใน Google Maps"}</span>
            </span>
          </button>
          <button type="button" onClick={() => sharePin(p)} className="flex min-h-14 flex-none items-center justify-center gap-2 rounded-[14px] border-2 border-[#006633] bg-white px-4 text-[15px] font-bold text-[#006633]"><Share2 size={18} />แชร์พิกัด</button>
        </div>

        <div className="flex flex-col gap-2">
          {!!p.items?.length && <div className="text-[13px] leading-relaxed text-gray-700"><b className="text-gray-900">{p.itemsLabel}:</b> {p.items.join(" · ")}</div>}
          {!!p.tags?.length && (
            <>
              <div className="flex flex-wrap gap-1.5" aria-label="แฮชแท็กเมนู">
                {p.tags.map((t) => {
                  const on = !!qn && bare(t).includes(qn);
                  return (
                    <button key={t} type="button" aria-pressed={on} aria-label={`ค้นหาร้านที่มี ${t}`} onClick={() => searchTag(t)}
                      className="h-8 rounded-full border-[1.5px] px-3 text-[13px] font-semibold"
                      style={on ? { background: "#006633", color: "#fff", borderColor: "#006633" } : { background: "#ECFDF5", color: "#065F46", borderColor: "#A7F3D0" }}>{t}</button>
                  );
                })}
              </div>
              <div className="text-[11px] text-gray-600">แตะแฮชแท็กเพื่อดูร้านอื่นที่มีเมนูเดียวกัน</div>
            </>
          )}
        </div>

        {c.vendor && (
          <section aria-label="รีวิวจากคนเดินงาน" className="flex flex-col gap-2.5 rounded-2xl border border-gray-200 bg-gray-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold">รีวิวจากคนเดินงาน</h3>
              {rt && <span className="inline-flex items-center gap-1.5"><Star size={18} fill={STAR_ON} color={STAR_ON} aria-hidden="true" /><b className="text-lg">{rt.avg}</b><span className="text-xs text-gray-600">({rt.count} รีวิว)</span></span>}
            </div>
            {!reviews.length && <p className="m-0 text-[13px] text-gray-600">ยังไม่มีรีวิว มาเป็นคนแรกที่รีวิวกันเลย</p>}
            {reviews.map((r, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{r.name.charAt(0)}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5"><span className="text-[13px] font-bold">{r.name}</span><Stars n={r.stars} /><span className="text-[11px] text-gray-600">{r.when}</span></div>
                  <p className="m-0 text-[13px] leading-relaxed text-gray-800">{r.text}</p>
                </div>
              </div>
            ))}
            <form onSubmit={(e) => postReview(p.id, e)} className="flex flex-col gap-2 border-t border-gray-200 pt-2.5">
              <div className="flex items-center gap-0.5">
                <span className="mr-1 text-xs font-semibold text-gray-700">ให้คะแนน</span>
                {[1, 2, 3, 4, 5].map((n) => {
                  const on = n <= d.stars;
                  return (
                    <button key={n} type="button" aria-label={`ให้ ${n} ดาว`} aria-pressed={d.stars === n} onClick={() => setDraft(p.id, { stars: n, err: "" })}
                      className="flex h-9 w-9 items-center justify-center">
                      <Star size={24} fill={on ? STAR_ON : STAR_OFF} color={on ? "#EAB308" : STAR_OFF} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  );
                })}
                <span className="ml-1 text-xs text-gray-600">{d.stars ? `${d.stars} ดาว` : "แตะเพื่อให้คะแนน"}</span>
              </div>
              <div className="flex gap-2">
                <input type="text" aria-label="เขียนรีวิว" maxLength={120} value={d.text} onChange={(e) => setDraft(p.id, { text: e.target.value, err: "" })}
                  placeholder="เขียนรีวิวสั้น ๆ เช่น อร่อย ราคาไม่แพง..." className="h-11 min-w-0 flex-1 rounded-xl border-[1.5px] border-gray-300 bg-white px-3 text-sm" />
                <button type="submit" className="flex h-11 flex-none items-center gap-1.5 rounded-xl bg-[#006633] px-3.5 text-sm font-bold text-white"><Send size={16} />โพสต์</button>
              </div>
              {d.err && <p role="alert" className="m-0 text-xs font-semibold text-red-700">{d.err}</p>}
            </form>
          </section>
        )}
      </div>
    </>
  );
}
