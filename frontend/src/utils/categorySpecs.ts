export type NormalizedSpecCategory =
  | 'smartphones'
  | 'laptops'
  | 'tablets'
  | 'audio'
  | 'smartwatches'
  | 'accessories';

export interface CategorySpecField {
  key: string;
  label: string;
  placeholder: string;
  suggestions?: string[];
  aliases?: string[];
  group: 'Core' | 'Display' | 'Camera & Optics' | 'Battery & Power' | 'Build & Connectivity';
  hint?: string;
}

export function normalizeSpecCategory(category: string): NormalizedSpecCategory {
  const c = (category || '').toLowerCase().trim();
  if (/smartphone|iphone|android|phone|mobile|foldable|gaming/.test(c)) return 'smartphones';
  if (/laptop|notebook|macbook|ultrabook|workstation/.test(c)) return 'laptops';
  if (/tablet|ipad|tab/.test(c)) return 'tablets';
  if (/audio|headphone|earbud|speaker|tws|sound/.test(c)) return 'audio';
  if (/watch|wearable/.test(c)) return 'smartwatches';
  if (/accessor|charger|gan|cable|adapter|power/.test(c)) return 'accessories';
  return 'smartphones';
}

export const CATEGORY_SPEC_SCHEMAS: Record<NormalizedSpecCategory, CategorySpecField[]> = {
  smartphones: [
    {
      key: 'Processor',
      label: 'Processor / Chipset',
      placeholder: 'e.g. Snapdragon 8 Gen 3 / Apple A17 Pro (3nm)',
      suggestions: ['Snapdragon 8 Gen 3', 'Apple A17 Pro (3nm)', 'MediaTek Dimensity 9300', 'Google Tensor G3'],
      aliases: ['Chipset', 'CPU'],
      group: 'Core',
    },
    {
      key: 'RAM',
      label: 'RAM Memory',
      placeholder: 'e.g. 12GB LPDDR5X',
      suggestions: ['8GB', '12GB', '16GB', '24GB'],
      aliases: ['Memory'],
      group: 'Core',
    },
    {
      key: 'Storage',
      label: 'Internal Storage',
      placeholder: 'e.g. 256GB / 512GB / 1TB UFS 4.0',
      suggestions: ['128GB / 256GB', '256GB / 512GB', '256GB / 512GB / 1TB'],
      aliases: ['Internal Storage', 'ROM'],
      group: 'Core',
    },
    {
      key: 'OS',
      label: 'Operating System',
      placeholder: 'e.g. Android 14 / iOS 18 / HarmonyOS',
      suggestions: ['iOS 18', 'Android 14', 'Android 15'],
      aliases: ['Operating System'],
      group: 'Core',
    },
    {
      key: 'Display',
      label: 'Display Size, Panel & Refresh Rate',
      placeholder: 'e.g. 6.7-inch LTPO AMOLED, 120Hz, 2600 nits',
      suggestions: ['6.7-inch OLED 120Hz', '6.8-inch Dynamic AMOLED 2X 120Hz', '6.78-inch AMOLED 144Hz'],
      aliases: ['Main Display', 'Screen'],
      group: 'Display',
    },
    {
      key: 'Rear Camera',
      label: 'Rear / Main Camera (MP)',
      placeholder: 'e.g. 50MP Main OIS + 50MP 5x Periscope + 48MP Ultrawide',
      suggestions: ['48MP Main + 12MP Ultrawide + 12MP 5x Telephoto', '200MP Main + 50MP 5x Periscope + 12MP Ultrawide', '50MP Main + 50MP Telephoto + 50MP Ultrawide'],
      aliases: ['Camera', 'Camera System', 'Main Camera'],
      group: 'Camera & Optics',
      hint: 'Include MP numbers (e.g. 50MP, 200MP) so Camera MP filters match automatically.',
    },
    {
      key: 'Front Camera',
      label: 'Front / Selfie Camera (MP)',
      placeholder: 'e.g. 12MP TrueDepth / 32MP',
      suggestions: ['12MP TrueDepth', '32MP', '50MP AF'],
      aliases: ['Selfie Camera'],
      group: 'Camera & Optics',
    },
    {
      key: 'Battery',
      label: 'Battery Capacity & Charging',
      placeholder: 'e.g. 5000 mAh, 100W Wired & 50W Wireless',
      suggestions: ['4422 mAh, Fast Charging & MagSafe', '5000 mAh, 45W Fast Charging', '5400 mAh, 100W SUPERVOOC'],
      aliases: ['Battery Capacity'],
      group: 'Battery & Power',
      hint: 'Include mAh and W (e.g. 5000 mAh, 100W) so Battery & Charging filters match automatically.',
    },
    {
      key: 'Connectivity',
      label: 'Network & Connectivity',
      placeholder: 'e.g. 5G, Dual SIM + eSIM, Wi-Fi 7, USB-C 3.2',
      suggestions: ['5G, Wi-Fi 7, Bluetooth 5.4, USB-C', '5G, Dual eSIM, Wi-Fi 6E, USB-C'],
      aliases: ['Network'],
      group: 'Build & Connectivity',
    },
    {
      key: 'Water Resistance',
      label: 'Build & IP Rating',
      placeholder: 'e.g. Titanium Frame, Ceramic Shield, IP68',
      suggestions: ['IP68 Water & Dust Resistant', 'Titanium Frame, IP68', 'IP68 + Gorilla Armor'],
      aliases: ['Build', 'Protection'],
      group: 'Build & Connectivity',
    },
  ],
  laptops: [
    {
      key: 'Processor',
      label: 'CPU / Processor',
      placeholder: 'e.g. Apple M3 Pro (12-Core) / Intel Core Ultra 9 185H',
      suggestions: ['Apple M3 Pro (3nm)', 'Intel Core Ultra 9 185H', 'AMD Ryzen 9'],
      aliases: ['CPU', 'Chipset'],
      group: 'Core',
    },
    {
      key: 'GPU',
      label: 'Graphics / GPU',
      placeholder: 'e.g. NVIDIA GeForce RTX 4070 8GB / 18-Core Apple GPU',
      suggestions: ['NVIDIA GeForce RTX 4070 8GB', '18-Core Apple GPU', 'Integrated Intel Arc'],
      aliases: ['Graphics'],
      group: 'Core',
    },
    {
      key: 'Memory',
      label: 'RAM / Unified Memory',
      placeholder: 'e.g. 18GB Unified Memory / 32GB DDR5',
      suggestions: ['16GB DDR5', '18GB Unified Memory', '32GB DDR5'],
      aliases: ['RAM'],
      group: 'Core',
    },
    {
      key: 'Storage',
      label: 'SSD Storage',
      placeholder: 'e.g. 512GB / 1TB PCIe Gen 4 NVMe SSD',
      suggestions: ['512GB NVMe SSD', '1TB NVMe SSD', '2TB NVMe SSD'],
      aliases: ['SSD', 'RAM & Storage'],
      group: 'Core',
    },
    {
      key: 'Display',
      label: 'Display Panel & Resolution',
      placeholder: 'e.g. 14.2-inch Liquid Retina XDR, 120Hz / 15.6-inch 3.5K OLED',
      suggestions: ['14.2-inch Liquid Retina XDR, 120Hz', '15.6-inch 3.5K OLED Touch'],
      aliases: ['Screen'],
      group: 'Display',
    },
    {
      key: 'Battery',
      label: 'Battery & Charging',
      placeholder: 'e.g. Up to 22 hours, 96W USB-C MagSafe',
      suggestions: ['Up to 22 hours', 'Up to 15 hours, 130W USB-C'],
      aliases: ['Battery Life'],
      group: 'Battery & Power',
    },
    {
      key: 'Ports',
      label: 'Ports & Connectivity',
      placeholder: 'e.g. 3x Thunderbolt 4, HDMI 2.1, SDXC, Wi-Fi 6E',
      suggestions: ['3x Thunderbolt 4, HDMI, SDXC, MagSafe 3', '2x Thunderbolt 4, USB-C, Wi-Fi 7'],
      aliases: ['Connectivity'],
      group: 'Build & Connectivity',
    },
    {
      key: 'Weight',
      label: 'Chassis & Weight',
      placeholder: 'e.g. CNC Aluminum Unibody, 1.55 kg',
      suggestions: ['CNC Aluminum, 1.55 kg', '1.86 kg'],
      aliases: ['Build'],
      group: 'Build & Connectivity',
    },
  ],
  tablets: [
    {
      key: 'Processor',
      label: 'Chipset / Processor',
      placeholder: 'e.g. Apple M4 (3nm) / Apple M2',
      suggestions: ['Apple M4 (3nm)', 'Apple M2', 'Snapdragon 8 Gen 3'],
      aliases: ['Chipset'],
      group: 'Core',
    },
    {
      key: 'Display',
      label: 'Display Size & Technology',
      placeholder: 'e.g. 13-inch Ultra Retina XDR Tandem OLED, 120Hz',
      suggestions: ['13-inch Ultra Retina XDR Tandem OLED, 120Hz', '11-inch Liquid Retina IPS'],
      aliases: ['Screen'],
      group: 'Display',
    },
    {
      key: 'Storage',
      label: 'Storage Options',
      placeholder: 'e.g. 256GB / 512GB / 1TB',
      suggestions: ['128GB / 256GB', '256GB / 512GB / 1TB'],
      aliases: ['RAM & Storage'],
      group: 'Core',
    },
    {
      key: 'Rear Camera',
      label: 'Camera & Lidar',
      placeholder: 'e.g. 12MP Wide + LiDAR Scanner',
      suggestions: ['12MP Wide + 12MP Center Stage Front'],
      aliases: ['Camera'],
      group: 'Camera & Optics',
    },
    {
      key: 'Battery',
      label: 'Battery Life',
      placeholder: 'e.g. Up to 10 hours web/video, USB-C',
      suggestions: ['Up to 10 hours', '10090 mAh, 45W'],
      aliases: ['Battery Life'],
      group: 'Battery & Power',
    },
    {
      key: 'Weight',
      label: 'Dimensions & Weight',
      placeholder: 'e.g. 579g, 5.1mm aluminum unibody',
      aliases: ['Build', 'Biometrics'],
      group: 'Build & Connectivity',
    },
  ],
  audio: [
    {
      key: 'Drivers',
      label: 'Driver Architecture',
      placeholder: 'e.g. 30mm Carbon Fiber / 8.4mm Dynamic Driver X / 80W Class D',
      suggestions: ['30mm Carbon Fiber Composite', '8.4mm Dynamic Driver X', '80W Class D Dual Tweeter + Woofer'],
      aliases: ['Audio Driver', 'Power Output'],
      group: 'Core',
    },
    {
      key: 'Noise Cancellation',
      label: 'Noise Cancellation / Acoustics',
      placeholder: 'e.g. Dual-Processor Active Noise Cancellation (ANC)',
      suggestions: ['Dual-Processor ANC + Transparency', '2x Active Noise Cancellation + Adaptive Audio', 'True Stereophonic 360° Sound'],
      aliases: ['ANC'],
      group: 'Core',
    },
    {
      key: 'Battery Life',
      label: 'Battery & Playtime',
      placeholder: 'e.g. 30 hours (ANC ON), 40 hours (ANC OFF)',
      suggestions: ['30 hours (ANC on), 40 hours (ANC off)', '8h Earbuds + 24h Case', '30+ hours portable playtime'],
      aliases: ['Battery'],
      group: 'Battery & Power',
    },
    {
      key: 'Codecs',
      label: 'Audio Codecs & Hi-Res',
      placeholder: 'e.g. LDAC, AAC, SBC, Spatial Audio',
      suggestions: ['LDAC, AAC, SBC', 'AAC, Spatial Audio', 'SBC, AAC, LC3, LDAC'],
      aliases: ['Frequency Response', 'Frequency Range'],
      group: 'Core',
    },
    {
      key: 'Connectivity',
      label: 'Bluetooth & Inputs',
      placeholder: 'e.g. Bluetooth 5.3 Multipoint, USB-C, 3.5mm Aux',
      suggestions: ['Bluetooth 5.3, Multipoint, USB-C', 'Bluetooth 5.2, 3.5mm Aux, RCA'],
      aliases: ['Inputs'],
      group: 'Build & Connectivity',
    },
    {
      key: 'Water Resistance',
      label: 'IP Rating & Protection',
      placeholder: 'e.g. IP54 Sweat & Dust / IP67 Waterproof',
      suggestions: ['IP54', 'IP67 Waterproof'],
      aliases: ['Protection'],
      group: 'Build & Connectivity',
    },
  ],
  smartwatches: [
    {
      key: 'Display',
      label: 'Display & Glass',
      placeholder: 'e.g. 1.5-inch Super AMOLED, Sapphire Crystal, 3000 nits',
      suggestions: ['49mm Sapphire Crystal Retina (3000 nits)', '1.5-inch Super AMOLED Sapphire Crystal'],
      aliases: ['Case'],
      group: 'Display',
    },
    {
      key: 'Processor',
      label: 'Watch Chipset',
      placeholder: 'e.g. Apple S9 SiP / Exynos W1000 (3nm)',
      suggestions: ['Apple S9 SiP', 'Exynos W1000 (3nm)', 'Snapdragon W5 + BES2700'],
      aliases: ['Chipset'],
      group: 'Core',
    },
    {
      key: 'Battery',
      label: 'Battery Endurance',
      placeholder: 'e.g. Up to 36h normal / 100h Smart Mode',
      suggestions: ['Up to 36 hours', 'Up to 40 hours', '500 mAh (100h Smart Mode)'],
      aliases: ['Battery Life'],
      group: 'Battery & Power',
    },
    {
      key: 'Sensors',
      label: 'Health & GPS Sensors',
      placeholder: 'e.g. Dual-frequency GPS, ECG, SpO2, BioActive Sensor',
      suggestions: ['Dual-Frequency GPS, ECG, Blood Oxygen, Temp'],
      group: 'Core',
    },
    {
      key: 'Water Resistance',
      label: 'Build & Water Rating',
      placeholder: 'e.g. Aerospace Titanium, 100m / 5ATM + IP68',
      suggestions: ['100m Water Resistant (EN13319)', '5ATM + IP68'],
      aliases: ['Water Rating'],
      group: 'Build & Connectivity',
    },
  ],
  accessories: [
    {
      key: 'Total Wattage',
      label: 'Power Output (W)',
      placeholder: 'e.g. 240W Max (140W Single Port)',
      suggestions: ['65W GaN', '140W USB-C PD 3.1', '240W Max'],
      aliases: ['Power Output'],
      group: 'Battery & Power',
    },
    {
      key: 'Ports',
      label: 'Ports & Connectors',
      placeholder: 'e.g. 3× USB-C + 1× USB-A',
      suggestions: ['3× USB-C + 1× USB-A', '2× USB-C + 1× USB-A'],
      aliases: ['Connectors'],
      group: 'Build & Connectivity',
    },
    {
      key: 'Technology',
      label: 'Charging / Hardware Tech',
      placeholder: 'e.g. GaNPrime & ActiveShield 2.0',
      suggestions: ['GaNPrime & ActiveShield 2.0', 'USB-C PD 3.1 + PPS', 'Qi2 / MagSafe 15W'],
      aliases: ['Features'],
      group: 'Core',
    },
    {
      key: 'Compatibility',
      label: 'Device Compatibility',
      placeholder: 'e.g. MacBook Pro, iPhone 15/16, Galaxy S24, iPad Pro',
      group: 'Build & Connectivity',
    },
  ],
};

export interface SpecFormMapping {
  structuredValues: Record<string, string>;
  customRows: Array<{ key: string; value: string }>;
}

/**
 * Splits a product's flat specifications dictionary into structured schema fields
 * for its category plus any custom/extra key-value pairs so zero data is lost.
 */
export function mapSpecificationsToSchema(
  category: string,
  specsRecord: Record<string, string>
): SpecFormMapping {
  const normCat = normalizeSpecCategory(category);
  const schema = CATEGORY_SPEC_SCHEMAS[normCat];
  const structuredValues: Record<string, string> = {};
  const usedKeys = new Set<string>();

  for (const field of schema) {
    const candidateNames = [field.key, ...(field.aliases || [])].map((n) => n.toLowerCase());
    const matchedEntry = Object.entries(specsRecord).find(([k, v]) => {
      if (!v || usedKeys.has(k)) return false;
      const kl = k.toLowerCase().trim();
      return candidateNames.includes(kl);
    });
    if (matchedEntry) {
      structuredValues[field.key] = matchedEntry[1];
      usedKeys.add(matchedEntry[0]);
    } else {
      structuredValues[field.key] = '';
    }
  }

  const customRows = Object.entries(specsRecord)
    .filter(([k]) => !usedKeys.has(k))
    .map(([key, value]) => ({ key, value }));

  return { structuredValues, customRows };
}

/**
 * Merges structured schema values + custom rows back into a clean specifications object.
 */
export function mergeSchemaToSpecifications(
  structuredValues: Record<string, string>,
  customRows: Array<{ key: string; value: string }>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(structuredValues)) {
    const key = k.trim();
    const val = v.trim();
    if (key && val) {
      result[key] = val;
    }
  }
  for (const row of customRows) {
    const key = row.key.trim();
    const val = row.value.trim();
    if (key && val && !result[key]) {
      result[key] = val;
    }
  }
  return result;
}
