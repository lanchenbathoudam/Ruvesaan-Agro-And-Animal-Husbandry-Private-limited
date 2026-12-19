# Ruvessan landing page: content inventory (Phase 0)

Fill every row marked TODO before Phase 3. Nothing on the public page ships with
placeholder numbers or invented reviews. If an item is not available, the
section that needs it is dropped, not faked.

## 1. Company facts
| Item | Value | Status |
|---|---|---|
| Legal name (exactly as on incorporation certificate) | Ruvesaan Agro And Animal Husbandry Private Limited (from repo name, VERIFY) | TODO verify |
| Brand name used on the site | Ruvessan (used across the app UI today) | TODO confirm |
| One-line description | | TODO |
| Tagline | Pure. Fresh. Natural. (already on login page) | confirm |
| Year started | | TODO |
| Location (village, district, state) | | TODO |
| Phone / WhatsApp | | TODO |
| Email | | TODO |
| Map link or coordinates | | TODO |
| Registrations to show in footer (CIN, FSSAI, GST) | | TODO |

## 2. Real numbers (stats section)
Use only figures you can defend. Demo seed data in the repo (15 sample cows,
names like Lakshmi and Gauri) is test data, not a business statistic.
| Stat | Value | Source / as-of date |
|---|---|---|
| Herd size (milking cows) | | TODO |
| Litres per day | | TODO |
| Years in operation | | TODO |
| Buyers served | | TODO |
| Optional: breeds kept | | TODO |

## 3. Social proof (only if real)
| Buyer / partner name | Logo file | Written permission to show | 
|---|---|---|
| | | TODO |

Testimonials: name, role, quote, written consent. No consent, no quote.

## 4. Photo shot list
Shoot on a phone in natural light, landscape unless noted. Keep originals;
drop them in the matching folder under images/ and they are converted to
WebP/AVIF in Phase 1.
| Folder | Shot | Needed | Min size |
|---|---|---|---|
| farm | Wide shot of the farm / sheds, morning light | 2-3 | 3000 px wide |
| farm | Pasture or fodder fields | 1-2 | 3000 px wide |
| herd | Cows grazing or in the shed (no faces of staff unless they agree) | 4-6 | 2400 px wide |
| herd | Close portrait of one calm cow | 2 | 2400 px wide |
| farm | Milking in progress, clean hands and steel pails | 2-3 | 2400 px wide |
| products | Milk in the container buyers receive | 2 | 2400 px wide |
| team | Owner / farm team, with consent | 1-2 | 2400 px wide |
| screenshots | Dashboard, milk entry, supply reconciliation, in light and dark (taken after Phase 3 data is real, with customer names blurred) | 4-6 | 1600 px wide |

## 5. Image specs used by the build
- Formats: AVIF first, WebP fallback, PNG only for logos needing alpha where AVIF/WebP are not enough.
- Widths exported: 640, 1280, 1920 (hero 2400). Set width and height attributes on every <img>.
- Budget: hero image under 120 KB (AVIF), any other image under 80 KB.
- Strip EXIF location data from any photo before publishing.
- File names: lowercase, hyphens, descriptive (herd-jersey-cow-pasture.jpg).

## 6. Already optimised (this folder)
| File | Original | Now (AVIF / WebP at 1672 or listed width) |
|---|---|---|
| backgrounds/aero-gold-glass-* | login-bg.png, 1618 KB | 35 KB AVIF / 57 KB WebP at 1672 px |
| brand/ruvessan-logo-mark-* | ruvessan-logo.png, 1661 KB | 32 KB AVIF / 68 KB WebP at 768 px |
| brand/ruvessan-logo-r | ruvessan-logo-r.png, 188 KB | 19 KB AVIF / 37 KB WebP |
Originals stay in frontend/public for the login page until Phase 4 switches it over.
