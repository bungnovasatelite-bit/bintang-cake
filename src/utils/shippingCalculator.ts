export const SHIPPING_RATE_PER_KM = 5000;
export const FREE_SHIPPING_DISTANCE_KM = 5;
export const MAX_LOCAL_AUTO_DISTANCE_KM = 40;

export interface Coordinates {
  lat: number;
  lon: number;
  displayName?: string;
}

// Titik 0 resmi toko: Jl. KH. Wahid Hasyim 2 Gg. Sungai 1 RT.11 No.83, Sempaja Barat, Samarinda Utara
export const DEFAULT_STORE_ORIGIN_COORDS: Coordinates = {
  lat: -0.4404629,
  lon: 117.1507394,
  displayName: 'Bintang Cake & Cookies (Jl. KH. Wahid Hasyim 2 Gg. Sungai 1, Samarinda)',
};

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
 * Menghitung ongkos kirim kurir berdasarkan jarak dari Titik 0 Bintang Cake & Cookies:
 * - Tarif standar: Rp 5.000 / km
 * - Diskon / Free Ongkir penuh apabila jarak <= 5 km (sama dengan atau kurang dari 5 km)
 * - Jika jarak > 5 km: dikenakan Rp 5.000 untuk setiap km tambahan setelah 5 km
 *   (Contoh: <= 5 km = Rp 0 / Free; 6 km = Rp 5.000; 7 km = Rp 10.000)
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
  const freeQuotaValue = FREE_SHIPPING_DISTANCE_KM * SHIPPING_RATE_PER_KM; // Rp 25.000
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

export function hasExplicitCity(address: string): boolean {
  return /\b(samarinda|balikpapan|tenggarong|bontang|sangatta|penajam|jakarta|bandung|surabaya|kalimantan timur|kaltim)\b/i.test(
    address
  );
}

export function buildGoogleMapsDirectionUrl(
  originAddress: string,
  destinationAddress: string,
  originCoords?: Coordinates | null
): string {
  // Gunakan koordinat Titik 0 jika tersedia agar Google Maps selalu memulai rute tepat dari lokasi toko
  const originParam = originCoords
    ? `${originCoords.lat},${originCoords.lon}`
    : encodeURIComponent(
        hasExplicitCity(originAddress) ? originAddress.trim() : `${originAddress.trim()}, Samarinda`
      );

  const trimmedDest = destinationAddress.trim();
  const destWithCity = trimmedDest
    ? hasExplicitCity(trimmedDest)
      ? trimmedDest
      : `${trimmedDest}, Samarinda, Kalimantan Timur`
    : '';

  const destinationParam = destWithCity ? encodeURIComponent(destWithCity) : originParam;
  return `https://www.google.com/maps/dir/?api=1&origin=${originParam}&destination=${destinationParam}&travelmode=driving`;
}

export function resolveKnownStoreOrigin(
  storeAddress: string,
  savedLat?: number,
  savedLng?: number
): Coordinates | null {
  if (typeof savedLat === 'number' && typeof savedLng === 'number' && !Number.isNaN(savedLat) && !Number.isNaN(savedLng)) {
    return {
      lat: savedLat,
      lon: savedLng,
      displayName: storeAddress || DEFAULT_STORE_ORIGIN_COORDS.displayName,
    };
  }

  if (/wahid\s*hasyim/i.test(storeAddress)) {
    return DEFAULT_STORE_ORIGIN_COORDS;
  }

  return null;
}

/**
 * Normalisasi alamat Indonesia & selalu mengutamakan konteks kota toko (Samarinda)
 * agar nama jalan yang sama di kota/pulau lain tidak menyebabkan jarak ribuan kilometer.
 */
function buildBoundedAddressCandidates(rawAddress: string, cityHint = 'Samarinda'): string[] {
  const cleaned = rawAddress.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const noRtRwNo = cleaned
    .replace(/\b(rt|rw)\.?\s*\d+/gi, ' ')
    .replace(/\b(no|nomor)\.?\s*\d+[a-z]?/gi, ' ')
    .replace(/\bblok\s*[a-z0-9-]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const noGang = noRtRwNo
    .replace(/\b(gg|gang)\.?\s*[a-z0-9\s.-]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const normalizeStreet = (s: string) =>
    s
      .replace(/\b(jl|jln)\.?\s*/gi, 'Jalan ')
      .replace(/\s+/g, ' ')
      .trim();

  const streetFull = normalizeStreet(noRtRwNo);
  const streetMain = normalizeStreet(noGang);

  const candidates = new Set<string>();
  const appendCity = (s: string) =>
    !s ? '' : hasExplicitCity(s) ? s : `${s}, ${cityHint}`;

  if (streetFull) candidates.add(appendCity(streetFull));
  if (streetMain) candidates.add(appendCity(streetMain));
  if (noRtRwNo) candidates.add(appendCity(noRtRwNo));
  if (noGang) candidates.add(appendCity(noGang));

  const bareStreet = streetMain
    .replace(/^Jalan\s+/i, '')
    .replace(/\b(perumahan|perum|komplek|kompleks|residences?|villa)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (bareStreet && bareStreet.length >= 4) {
    candidates.add(hasExplicitCity(bareStreet) ? bareStreet : `${bareStreet} ${cityHint}`);

    // Fallback nama kawasan/jalan utama jika nama sub-cluster/jalan kecil (misal "bengkuring srikaya") tidak terindeks
    const words = bareStreet.split(/\s+/).filter((w) => w.length >= 3 && !/^(jalan|kota|kecamatan|kelurahan)$/i.test(w));
    if (words.length >= 2) {
      candidates.add(`${words.slice(0, -1).join(' ')} ${cityHint}`);
      if (words[0].length >= 4) {
        candidates.add(`${words[0]} ${cityHint}`);
      }
      if (words[words.length - 1].length >= 4) {
        candidates.add(`Jalan ${words[words.length - 1]} ${cityHint}`);
      }
    }
  }

  return Array.from(candidates).filter((c) => c.length >= 4);
}

function haversineStraightKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export async function geocodeIndonesianAddress(
  address: string,
  originBias: Coordinates = DEFAULT_STORE_ORIGIN_COORDS,
  cityHint = 'Samarinda'
): Promise<Coordinates | null> {
  const candidates = buildBoundedAddressCandidates(address, cityHint);
  const allowOutsideBounds = hasExplicitCity(address) && !/samarinda/i.test(address);

  // Bounding box ±0.28 derajat (~31 km) mengelilingi Titik 0 toko
  const minLon = (originBias.lon - 0.28).toFixed(4);
  const maxLon = (originBias.lon + 0.28).toFixed(4);
  const minLat = (originBias.lat - 0.28).toFixed(4);
  const maxLat = (originBias.lat + 0.28).toFixed(4);
  const viewboxParam = `viewbox=${minLon},${maxLat},${maxLon},${minLat}`;

  const queryNominatim = async (q: string, bounded: boolean): Promise<Coordinates[]> => {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=id&limit=5&q=${encodeURIComponent(q)}&${viewboxParam}${bounded ? '&bounded=1' : ''}`;
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data
      .filter((d) => d?.lat && d?.lon)
      .map((d) => ({
        lat: parseFloat(d.lat),
        lon: parseFloat(d.lon),
        displayName: d.display_name,
      }));
  };

  // 1. Cari terlebih dahulu di dalam area lokal toko (bounded=1)
  for (const query of candidates) {
    try {
      const results = await queryNominatim(query, true);
      if (results.length > 0) {
        results.sort((a, b) => haversineStraightKm(originBias, a) - haversineStraightKm(originBias, b));
        return results[0];
      }
    } catch {
      // Lanjut ke kandidat berikutnya
    }
  }

  // 2. Hanya cari di luar bounding box jika pengguna secara eksplisit menuliskan nama kota luar Samarinda
  if (allowOutsideBounds) {
    for (const query of candidates) {
      try {
        const results = await queryNominatim(query, false);
        if (results.length > 0) {
          results.sort((a, b) => haversineStraightKm(originBias, a) - haversineStraightKm(originBias, b));
          return results[0];
        }
      } catch {
        // Lanjut
      }
    }
  }

  return null;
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
    // Fallback ke perkiraan rute darat jika OSRM gagal
  }

  const estimateKm = Math.round(haversineStraightKm(origin, destination) * 1.25 * 10) / 10;
  return {
    distanceKm: estimateKm,
    source: 'estimate',
  };
}

export function extractCityHintFromDisplay(displayName?: string): string {
  if (!displayName) return 'Samarinda';
  const parts = displayName.split(',').map((p) => p.trim());
  const match = parts.find((p) =>
    /samarinda|balikpapan|jakarta|bandung|surabaya|yogyakarta|semarang|medan|makassar|tenggarong|bontang/i.test(p)
  );
  return match || 'Samarinda';
}
