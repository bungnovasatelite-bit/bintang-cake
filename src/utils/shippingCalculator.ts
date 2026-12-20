export const SHIPPING_RATE_PER_KM = 3000;
export const FREE_SHIPPING_DISTANCE_KM = 5;

export interface ShippingCalculation {
  isCalculated: boolean;
  rawDistanceKm: number | null;
  billableDistanceKm: number;
  baseRateCost: number;
  freeShippingDiscount: number;
  extraKm: number;
  shippingFee: number;
  isFree: boolean;
}

/**
 * Menghitung ongkos kirim kurir berdasarkan jarak (km):
 * - Tarif standar: Rp 3.000 / km
 * - Promo Free Ongkir hingga 5 km pertama (maksimal potongan Rp 15.000)
 * - Lebih dari 5 km: dikenakan Rp 3.000 untuk setiap penambahan km setelah 5 km
 *   (Contoh: 5 km = Rp 0 / Free; 6 km = Rp 3.000; 7 km = Rp 6.000)
 */
export function calculateCourierShipping(distanceKm: number | null): ShippingCalculation {
  if (distanceKm === null || Number.isNaN(distanceKm) || distanceKm < 0) {
    return {
      isCalculated: false,
      rawDistanceKm: null,
      billableDistanceKm: 0,
      baseRateCost: 0,
      freeShippingDiscount: 0,
      extraKm: 0,
      shippingFee: 0,
      isFree: true,
    };
  }

  const normalizedKm = Math.round(distanceKm * 10) / 10;
  const billableKm = normalizedKm <= FREE_SHIPPING_DISTANCE_KM
    ? normalizedKm
    : Math.ceil(normalizedKm);

  const baseRateCost = Math.round(billableKm * SHIPPING_RATE_PER_KM);
  const freeQuotaValue = FREE_SHIPPING_DISTANCE_KM * SHIPPING_RATE_PER_KM; // Rp 15.000
  const freeShippingDiscount = normalizedKm <= FREE_SHIPPING_DISTANCE_KM
    ? baseRateCost
    : freeQuotaValue;

  const extraKm = Math.max(0, Math.ceil(normalizedKm) - FREE_SHIPPING_DISTANCE_KM);
  const shippingFee = normalizedKm <= FREE_SHIPPING_DISTANCE_KM
    ? 0
    : extraKm * SHIPPING_RATE_PER_KM;

  return {
    isCalculated: true,
    rawDistanceKm: normalizedKm,
    billableDistanceKm: billableKm,
    baseRateCost,
    freeShippingDiscount,
    extraKm,
    shippingFee,
    isFree: shippingFee === 0,
  };
}

export function buildGoogleMapsDirectionUrl(originAddress: string, destinationAddress: string): string {
  const origin = encodeURIComponent(originAddress.trim() || 'Bintang Cake & Cookies');
  const destination = encodeURIComponent(destinationAddress.trim());
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
}

export interface Coordinates {
  lat: number;
  lon: number;
  displayName?: string;
}

/**
 * Normalisasi alamat Indonesia (menghapus detail gang/RT/RW/nomor rumah secara bertahap)
 * agar geocoder peta dapat menemukan titik jalan utama secara akurat.
 */
function buildAddressCandidates(rawAddress: string, cityHint?: string): string[] {
  const cleaned = rawAddress.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const noGangRt = cleaned
    .replace(/\b(gg|gang)\.?\s*[a-z0-9\s.-]*/gi, ' ')
    .replace(/\b(rt|rw)\.?\s*\d+/gi, ' ')
    .replace(/\b(no|nomor)\.?\s*\d+[a-z]?/gi, ' ')
    .replace(/\bblok\s*[a-z0-9-]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const expandJl = (s: string) =>
    s
      .replace(/\bjl\.?\s*/gi, 'Jalan ')
      .replace(/\bjln\.?\s*/gi, 'Jalan ')
      .replace(/\bkh\.?\s*/gi, '')
      .replace(/\bk\.h\.?\s*/gi, '')
      .replace(/\b([0-9]+)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const candidates = new Set<string>();
  candidates.add(cleaned);
  if (noGangRt) candidates.add(noGangRt);

  const expandedMain = expandJl(noGangRt || cleaned);
  if (expandedMain) candidates.add(expandedMain);

  const baseForCity = expandedMain || noGangRt || cleaned;
  const inferredCity = cityHint || (/wahid\s*hasyim\s*2|ks\.?\s*tubun/i.test(cleaned) ? 'Samarinda' : '');
  if (inferredCity && !baseForCity.toLowerCase().includes(inferredCity.toLowerCase())) {
    candidates.add(`${baseForCity} ${inferredCity}`);
    if (noGangRt) candidates.add(`${noGangRt} ${inferredCity}`);
  }

  return Array.from(candidates).filter((c) => c.length >= 4);
}

export async function geocodeIndonesianAddress(
  address: string,
  cityHint?: string
): Promise<Coordinates | null> {
  const candidates = buildAddressCandidates(address, cityHint);
  for (const query of candidates) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=id&limit=1&q=${encodeURIComponent(query)}`;
      const res = await fetch(url, {
        headers: {
          'Accept': 'application/json',
        },
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0 && data[0].lat && data[0].lon) {
        return {
          lat: parseFloat(data[0].lat),
          lon: parseFloat(data[0].lon),
          displayName: data[0].display_name,
        };
      }
    } catch {
      // Coba kandidat berikutnya
    }
  }
  return null;
}

function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  // Faktor jalan raya rata-rata ~1.25 dari garis lurus
  return Math.round(R * c * 1.25 * 10) / 10;
}

export async function fetchDrivingDistanceKm(
  origin: Coordinates,
  destination: Coordinates
): Promise<{ distanceKm: number; source: 'route' | 'estimate' }> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${destination.lon},${destination.lat}?overview=false`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data?.code === 'Ok' && Array.isArray(data.routes) && data.routes[0]?.distance != null) {
        const km = Math.round((data.routes[0].distance / 1000) * 10) / 10;
        return { distanceKm: km, source: 'route' };
      }
    }
  } catch {
    // Fallback ke Haversine jika rute OSRM gagal
  }

  return {
    distanceKm: haversineKm(origin, destination),
    source: 'estimate',
  };
}

export function extractCityHintFromDisplay(displayName?: string): string | undefined {
  if (!displayName) return undefined;
  const parts = displayName.split(',').map((p) => p.trim());
  // Cari nama kota / kabupaten yang umum pada format Nominatim Indonesia
  const match = parts.find((p) =>
    /samarinda|balikpapan|jakarta|bandung|surabaya|yogyakarta|semarang|medan|makassar|tenggarong|bontang/i.test(p)
  );
  return match;
}
