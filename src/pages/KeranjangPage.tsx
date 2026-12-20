import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  CheckCircle2,
  Store,
  Truck,
  Clock,
  Calendar,
  CalendarDays,
  QrCode,
  Building2,
  ArrowRight,
  Loader2,
  Copy,
  Check,
  AlertCircle,
  MessageCircle,
  MessageSquare,
  Banknote,
  Download,
  Maximize2,
  X,
  MapPin,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useNavigation } from '../context/NavigationContext';
import { useCMS } from '../context/CMSContext';
import { pushOrderToSupabase } from '../lib/database';
import {
  SHIPPING_RATE_PER_KM,
  FREE_SHIPPING_DISTANCE_KM,
  MAX_LOCAL_AUTO_DISTANCE_KM,
  DEFAULT_STORE_ORIGIN_COORDS,
  Coordinates,
  calculateCourierShipping,
  buildGoogleMapsDirectionUrl,
  resolveKnownStoreOrigin,
  geocodeIndonesianAddress,
  fetchDrivingDistanceKm,
  extractCityHintFromDisplay,
} from '../utils/shippingCalculator';

export const KeranjangPage: React.FC = () => {
  const { items, updateQuantity, removeFromCart, subtotal, totalItems, clearCart } = useCart();
  const { setActiveTab } = useNavigation();
  const { storeConfig } = useCMS();

  // Delivery & Payment mode state
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'courier'>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'transfer' | 'cod'>('qris');
  const [codCustomerType, setCodCustomerType] = useState<'new' | 'existing'>('new');
  const [dpPayVia, setDpPayVia] = useState<'qris' | 'transfer'>('qris');
  const [successPayView, setSuccessPayView] = useState<'qris' | 'transfer'>('qris');

  const getPaymentLabel = (method: 'qris' | 'transfer' | 'cod', codType: 'new' | 'existing') => {
    if (method === 'qris') return 'QRIS Instant';
    if (method === 'transfer') return 'Transfer Bank';
    return codType === 'new' ? 'COD - Pelanggan Baru (DP 50%)' : 'COD (Pelanggan Lama)';
  };

  // Calon pembeli selalu mulai dari kosong sehingga mengisi data masing-masing
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Alamat pengantaran & kalkulator jarak ongkir (kurir pengiriman)
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [distanceInput, setDistanceInput] = useState('');
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);
  const [distanceStatus, setDistanceStatus] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const isManualDistanceRef = useRef(false);
  const storeCoordsCacheRef = useRef<{ address: string; coords: Coordinates } | null>(null);

  // Jadwal pengantaran / pengambilan yang dapat diisi langsung oleh customer
  const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  const todayStr = getLocalTodayStr();
  const [pickedDate, setPickedDate] = useState('');
  const [pickedTimeSlot, setPickedTimeSlot] = useState('10:00 - 13:00 (Pagi)');
  const [scheduleTime, setScheduleTime] = useState('');

  // Kotak isian kartu ucapan pesanan
  const [cartGreetingNote, setCartGreetingNote] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<{ id: string; msg: string } | null>(null);
  const [lastOrderedItems, setLastOrderedItems] = useState<typeof items>([]);
  const [lastItemsSubtotal, setLastItemsSubtotal] = useState(0);
  const [lastShippingFee, setLastShippingFee] = useState(0);
  const [lastDistanceKm, setLastDistanceKm] = useState<number | null>(null);
  const [lastScheduleTime, setLastScheduleTime] = useState('');
  const [lastPaymentMethod, setLastPaymentMethod] = useState<'qris' | 'transfer' | 'cod'>('qris');
  const [lastCodCustomerType, setLastCodCustomerType] = useState<'new' | 'existing'>('new');
  const [isCopied, setIsCopied] = useState(false);
  const [isQrisDownloaded, setIsQrisDownloaded] = useState(false);
  const [qrisModalAmount, setQrisModalAmount] = useState<number | null>(null);

  // Perhitungan ongkos kirim kurir (Rp 5.000/km dari Titik 0 Toko, Diskon Free Ongkir <= 5 km)
  const storeOriginAddress =
    storeConfig.boutiqueAddress?.trim() || 'Jl. KH.Wahid Hasyim 2 GG.Sungai 1 RT.11 No.83';
  const knownStoreCoords = resolveKnownStoreOrigin(
    storeOriginAddress,
    storeConfig.storeLatitude,
    storeConfig.storeLongitude
  );
  const normalizedDistanceStr = distanceInput.replace(',', '.').trim();
  const parsedDistanceKm =
    normalizedDistanceStr !== '' && !Number.isNaN(Number(normalizedDistanceStr))
      ? Math.max(0, Number(normalizedDistanceStr))
      : null;
  const shippingCalc =
    deliveryMode === 'courier'
      ? calculateCourierShipping(parsedDistanceKm)
      : calculateCourierShipping(0);
  const shippingFee = deliveryMode === 'courier' ? shippingCalc.shippingFee : 0;
  const grandTotal = subtotal + shippingFee;

  const resolveStoreCoords = async (): Promise<Coordinates | null> => {
    if (knownStoreCoords) {
      return knownStoreCoords;
    }
    if (
      storeCoordsCacheRef.current &&
      storeCoordsCacheRef.current.address === storeOriginAddress
    ) {
      return storeCoordsCacheRef.current.coords;
    }
    const found = await geocodeIndonesianAddress(storeOriginAddress, DEFAULT_STORE_ORIGIN_COORDS);
    if (found) {
      storeCoordsCacheRef.current = { address: storeOriginAddress, coords: found };
    }
    return found || DEFAULT_STORE_ORIGIN_COORDS;
  };

  const calculateDistanceFromAddress = async (overrideAddress?: string) => {
    const destText = (overrideAddress ?? deliveryAddress).trim();
    if (destText.length < 5) {
      setDistanceStatus({
        type: 'error',
        text: 'Masukkan alamat pengantaran yang lengkap terlebih dahulu.',
      });
      return;
    }

    setIsCalculatingDistance(true);
    setDistanceStatus({
      type: 'info',
      text: 'Menghitung jarak dari Titik 0 Bintang Cake & Cookies...',
    });

    try {
      const originCoords = await resolveStoreCoords();
      if (!originCoords) {
        setDistanceStatus({
          type: 'error',
          text: 'Titik lokasi toko belum terjangkau otomatis. Klik "Google Maps" lalu isi angka jarak (km).',
        });
        return;
      }

      const cityHint = extractCityHintFromDisplay(originCoords.displayName);
      const destCoords = await geocodeIndonesianAddress(destText, originCoords, cityHint);
      if (!destCoords) {
        setDistanceStatus({
          type: 'info',
          text: 'Nama gang/alamat spesifik belum ditemukan otomatis di peta. Klik "Google Maps" untuk cek jarak pasti dari toko, lalu ketik angka km di kolom Jarak.',
        });
        return;
      }

      const { distanceKm, source } = await fetchDrivingDistanceKm(originCoords, destCoords);
      if (distanceKm > MAX_LOCAL_AUTO_DISTANCE_KM) {
        setDistanceInput('');
        setDistanceStatus({
          type: 'error',
          text: `Alamat terdeteksi terlalu jauh (${distanceKm} km, kemungkinan di luar kota). Klik "Google Maps" untuk melihat jarak sebenarnya lalu ketik angka km yang sesuai.`,
        });
        return;
      }

      isManualDistanceRef.current = false;
      setDistanceInput(String(distanceKm));
      setValidationError(null);
      setDistanceStatus({
        type: 'success',
        text:
          source === 'route'
            ? `Jarak dari Titik 0 toko terdeteksi otomatis: ${distanceKm} km.`
            : `Perkiraan jarak terdeteksi: ${distanceKm} km. Anda dapat menyesuaikan angka km sesuai Google Maps.`,
      });
    } finally {
      setIsCalculatingDistance(false);
    }
  };

  const calculateDistanceFromGps = async () => {
    if (!navigator.geolocation) {
      setDistanceStatus({
        type: 'error',
        text: 'Perangkat Anda tidak mendukung deteksi GPS browser.',
      });
      return;
    }

    setIsCalculatingDistance(true);
    setDistanceStatus({
      type: 'info',
      text: 'Mengambil koordinat GPS lokasi Anda...',
    });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const originCoords = await resolveStoreCoords();
          if (!originCoords) {
            setDistanceStatus({
              type: 'error',
              text: 'Titik alamat toko belum terjangkau otomatis. Silakan cek di Google Maps dan isi km.',
            });
            setIsCalculatingDistance(false);
            return;
          }
          const destCoords: Coordinates = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          };
          const { distanceKm } = await fetchDrivingDistanceKm(originCoords, destCoords);
          if (distanceKm > MAX_LOCAL_AUTO_DISTANCE_KM) {
            setDistanceInput('');
            setDistanceStatus({
              type: 'error',
              text: `Jarak GPS terdeteksi terlalu jauh (${distanceKm} km). Silakan cek di "Google Maps" dan ketik jarak pengantaran (km).`,
            });
            return;
          }
          isManualDistanceRef.current = false;
          setDistanceInput(String(distanceKm));
          setValidationError(null);
          setDistanceStatus({
            type: 'success',
            text: `Jarak dari GPS Anda ke Titik 0 toko terdeteksi: ${distanceKm} km.`,
          });
        } finally {
          setIsCalculatingDistance(false);
        }
      },
      () => {
        setIsCalculatingDistance(false);
        setDistanceStatus({
          type: 'error',
          text: 'Izin lokasi GPS ditolak/gagal. Silakan cek jarak di Google Maps lalu masukkan km.',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Hitung jarak otomatis saat alamat pengantaran selesai diketik (debounce)
  useEffect(() => {
    if (deliveryMode !== 'courier') return;
    if (isManualDistanceRef.current) return;
    const trimmed = deliveryAddress.trim();
    if (trimmed.length < 8) return;

    const timer = setTimeout(() => {
      void calculateDistanceFromAddress(trimmed);
    }, 1200);

    return () => clearTimeout(timer);
  }, [deliveryAddress, deliveryMode]);

  const formatDateIndo = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const getOffsetDateStr = (daysAhead: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const setQuickDate = (daysAhead: number) => {
    setPickedDate(getOffsetDateStr(daysAhead));
    if (validationError) setValidationError(null);
  };

  useEffect(() => {
    if (pickedDate) {
      setScheduleTime(`${formatDateIndo(pickedDate)} • ${pickedTimeSlot}`);
    } else {
      setScheduleTime('');
    }
  }, [pickedDate, pickedTimeSlot]);

  const handleCopyAccount = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleDownloadQris = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const src = storeConfig.qrisImage;
    if (!src) return;

    const ext = src.startsWith('data:image/png') ? 'png' : 'jpg';
    const filename = `QRIS-Bintang-Cake-and-Cookies.${ext}`;

    const triggerDownload = (href: string) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setIsQrisDownloaded(true);
      setTimeout(() => setIsQrisDownloaded(false), 2500);
    };

    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerDownload(blobUrl);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      if (src.startsWith('data:')) {
        triggerDownload(src);
      } else {
        window.open(src, '_blank', 'noreferrer');
      }
    }
  };

  const handleCheckout = async () => {
    // Validasi input pembeli
    if (!customerName.trim()) {
      setValidationError('Silakan masukkan Nama Lengkap Anda.');
      return;
    }
    if (!customerPhone.trim()) {
      setValidationError('Silakan masukkan Nomor WhatsApp Anda yang aktif.');
      return;
    }
    if (deliveryMode === 'courier' && !deliveryAddress.trim()) {
      setValidationError('Silakan masukkan Alamat Lengkap Pengantaran.');
      return;
    }
    if (deliveryMode === 'courier' && (parsedDistanceKm === null || parsedDistanceKm < 0)) {
      setValidationError('Silakan hitung jarak otomatis atau masukkan jarak pengantaran (km) dari Bintang Cake & Cookies ke alamat Anda.');
      return;
    }
    if (!pickedDate) {
      setValidationError('Silakan pilih Tanggal Pengambilan / Pengantaran terlebih dahulu.');
      return;
    }

    setValidationError(null);
    setIsSubmitting(true);

    const finalAddress = deliveryMode === 'pickup'
      ? (storeConfig.boutiqueAddress ? `Ambil di Toko (${storeConfig.boutiqueAddress})` : 'Ambil Langsung di Toko Bintang Cake & Cookies')
      : deliveryAddress.trim();

    const finalSchedule = scheduleTime || `${formatDateIndo(pickedDate)} • ${pickedTimeSlot}`;
    const paymentLabel = getPaymentLabel(paymentMethod, codCustomerType);
    const dpAmount = paymentMethod === 'cod' && codCustomerType === 'new' ? Math.ceil(grandTotal * 0.5) : 0;
    const noteParts: string[] = [];
    if (deliveryMode === 'courier' && shippingCalc.isCalculated) {
      noteParts.push(
        shippingCalc.isFree
          ? `Ongkir Kurir (${shippingCalc.rawDistanceKm} km): FREE ONGKIR (Promo <= ${FREE_SHIPPING_DISTANCE_KM} km)`
          : `Ongkir Kurir (${shippingCalc.rawDistanceKm} km, +${shippingCalc.extraKm} km setelah ${FREE_SHIPPING_DISTANCE_KM} km): ${formatIDR(shippingFee)}`
      );
    }
    if (dpAmount > 0) {
      noteParts.push(`COD Pelanggan Baru: Wajib DP 50% (${formatIDR(dpAmount)})`);
    }

    try {
      const res = await pushOrderToSupabase({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryMode,
        scheduleTime: finalSchedule,
        deliveryAddress: finalAddress,
        subtotal,
        discount: 0,
        totalAmount: grandTotal,
        paymentMethod: paymentLabel,
        notes: noteParts.length > 0 ? noteParts.join(' | ') : undefined,
        items: items.map(item => ({
          productId: item.productId,
          productName: item.name,
          price: item.price,
          quantity: item.quantity,
          selectedSize: item.selectedSize,
          note: item.note || (cartGreetingNote ? `Kartu Ucapan: "${cartGreetingNote}"` : undefined),
        })),
      });

      setLastOrderedItems([...items]);
      setLastItemsSubtotal(subtotal);
      setLastShippingFee(shippingFee);
      setLastDistanceKm(deliveryMode === 'courier' ? shippingCalc.rawDistanceKm : null);
      setLastScheduleTime(finalSchedule);
      setLastPaymentMethod(paymentMethod);
      setLastCodCustomerType(codCustomerType);
      setSuccessPayView(paymentMethod === 'transfer' ? 'transfer' : paymentMethod === 'cod' ? dpPayVia : 'qris');

      if (res.success) {
        setOrderSuccessMsg({
          id: res.orderId || 'BC-000',
          msg: `Pesanan berhasil diproses! Nomor Pesanan Anda: #${res.orderId}. Terima kasih telah memesan di Bintang Cake and Cookies.`
        });
        clearCart();
      } else {
        setOrderSuccessMsg({
          id: res.orderId || 'BC-000',
          msg: `Pesanan berhasil dicatat! Nomor Pesanan Anda: #${res.orderId}. Terima kasih telah memesan di Bintang Cake and Cookies.`
        });
        clearCart();
      }
    } catch (err) {
      console.error(err);
      setValidationError('Terjadi kesalahan saat memproses pesanan. Silakan coba kembali.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatIDR = (val: number) => 'Rp ' + val.toLocaleString('id-ID');

  // Nomor WhatsApp tujuan konfirmasi resmi: 0821-5873-9760
  const officialWaNumber = '6282158739760';

  // Reusable renderers untuk detail QRIS & Rekening Bank agar selalu konsisten di Checkout & Konfirmasi
  const renderQrisBox = (amountToPay: number, caption?: string) => (
    <div className="space-y-2.5 text-center">
      {storeConfig.qrisImage ? (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setQrisModalAmount(amountToPay);
          }}
          className="inline-block p-2.5 bg-white rounded-2xl border border-[#E8DACB] shadow-xs cursor-pointer hover:border-[#4A2810] transition-colors group"
          title="Ketuk untuk memperbesar & memindai QRIS"
        >
          <img
            src={storeConfig.qrisImage}
            alt="QRIS Bintang Cake & Cookies"
            className="w-44 h-44 object-contain mx-auto rounded-lg"
          />
          <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#8B5E3C] group-hover:text-[#4A2810]">
            <Maximize2 className="w-3 h-3" />
            Ketuk gambar untuk memperbesar QRIS
          </span>
        </div>
      ) : (
        <div className="p-3 bg-white rounded-2xl border border-[#E8DACB] text-center">
          <QrCode className="w-12 h-12 text-[#4A2810] mx-auto mb-1 opacity-75" />
          <span className="text-[11px] font-bold text-[#3D2314]">QRIS Resmi Bintang Cake &amp; Cookies</span>
        </div>
      )}

      {storeConfig.qrisCode && (
        <div>
          <p className="text-[11px] font-mono text-[#5C4534] bg-white px-2.5 py-1 rounded-lg border border-[#E8DACB] inline-block max-w-full truncate">
            {storeConfig.qrisCode}
          </p>
        </div>
      )}

      {storeConfig.qrisImage && (
        <div className="grid grid-cols-2 gap-2 max-w-xs mx-auto pt-0.5">
          <button
            type="button"
            onClick={handleDownloadQris}
            className="py-2 px-3 rounded-xl bg-[#4A2810] hover:bg-[#341A08] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            {isQrisDownloaded ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#A7F3D0]" />
                <span>QRIS Terunduh</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download QRIS</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQrisModalAmount(amountToPay);
            }}
            className="py-2 px-3 rounded-xl bg-white hover:bg-[#FAF5EE] border border-[#E8DACB] text-[#4A2810] text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Pindai QRIS</span>
          </button>
        </div>
      )}

      <p className="text-[10.5px] text-[#6B5749] leading-relaxed">
        {caption || 'Pindai langsung atau Download QRIS di atas sebelum konfirmasi WhatsApp untuk pembayaran sebesar'}{' '}
        <span className="font-price font-bold text-[#3D2314]">{formatIDR(amountToPay)}</span>.
      </p>
    </div>
  );

  const renderQrisZoomModal = () => {
    if (qrisModalAmount === null || !storeConfig.qrisImage || typeof document === 'undefined') return null;
    return createPortal(
      <div
        onClick={() => setQrisModalAmount(null)}
        className="fixed inset-0 z-[999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-[#E8DACB] space-y-4 text-center"
        >
          <div className="flex items-center justify-between">
            <div className="text-left">
              <h4 className="font-serif font-bold text-sm text-[#3D2314]">
                Pindai QRIS Pembayaran
              </h4>
              <p className="text-[11px] text-[#8C7A6B]">
                Bintang Cake &amp; Cookies
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQrisModalAmount(null)}
              className="p-1.5 rounded-full bg-[#FAF5EE] text-[#4A2810] hover:bg-[#EFE5D9] cursor-pointer"
              aria-label="Tutup tampilan QRIS"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 bg-[#FAF5EE] rounded-2xl border border-[#E8DACB]">
            <img
              src={storeConfig.qrisImage}
              alt="QRIS Bintang Cake & Cookies"
              className="w-full max-w-[260px] h-auto object-contain mx-auto rounded-xl bg-white p-2"
            />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-[#8C7A6B] block">Nominal Pembayaran:</span>
            <span className="font-price font-bold text-lg text-[#4A2810]">
              {formatIDR(qrisModalAmount)}
            </span>
            {storeConfig.qrisCode && (
              <p className="text-[10.5px] font-mono text-[#5C4534] break-all pt-1">
                {storeConfig.qrisCode}
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadQris}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#4A2810] hover:bg-[#341A08] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isQrisDownloaded ? (
                <>
                  <Check className="w-4 h-4 text-[#A7F3D0]" />
                  <span>QRIS Terunduh</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Kode QRIS</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setQrisModalAmount(null)}
              className="py-2.5 px-4 rounded-xl bg-[#F5EFE6] hover:bg-[#EFE5D9] text-[#4A2810] text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderBankBox = (amountToPay: number, caption?: string) => {
    const bankNameText = storeConfig.bankName || 'BRI (Bank Rakyat Indonesia)';
    const bankAccountText = storeConfig.bankAccount || '062901777777536 a/n Inneke Sulistyanti';
    const fullBankCopyText = `${bankNameText} - ${bankAccountText}`;

    return (
      <div className="space-y-2 text-xs text-left">
        <div className="p-2.5 rounded-xl bg-white border border-[#E8DACB] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] text-[#8C7A6B] block">Bank Tujuan:</span>
            <span className="font-bold text-[#3D2314]">{bankNameText}</span>
            <span className="block font-mono text-xs text-[#4A2810] font-semibold mt-0.5 break-all">
              {bankAccountText}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleCopyAccount(fullBankCopyText);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#FAF5EE] border border-[#E8DACB] text-[10.5px] font-bold text-[#4A2810] hover:bg-[#F3E8DA] flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            {isCopied ? (
              <>
                <Check className="w-3 h-3 text-[#2C6E49]" />
                <span className="text-[#2C6E49]">Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>

        {isCopied && (
          <p className="text-[10px] font-semibold text-[#2C6E49] bg-[#E3EFE3] px-2.5 py-1 rounded-lg text-center">
            Disalin: {fullBankCopyText}
          </p>
        )}

        <p className="text-[10.5px] text-[#6B5749] text-center">
          {caption || 'Silakan transfer sesuai nominal'}{' '}
          <span className="font-price font-bold text-[#3D2314]">{formatIDR(amountToPay)}</span>.
        </p>
      </div>
    );
  };

  // Jika pesanan telah berhasil
  if (orderSuccessMsg) {
    const itemsList = lastOrderedItems.length > 0
      ? lastOrderedItems.map(it => `• ${it.quantity}x ${it.name} [${it.selectedSize || it.packageType}] - ${formatIDR(it.price * it.quantity)}`).join('\n')
      : 'Pesanan Aneka Kue Bintang Cake and Cookies';

    const itemsTotal = lastOrderedItems.length > 0
      ? lastOrderedItems.reduce((sum, it) => sum + it.price * it.quantity, 0)
      : lastItemsSubtotal;
    const lastOrderedTotal = itemsTotal + lastShippingFee;
    const isLastCodNew = lastPaymentMethod === 'cod' && lastCodCustomerType === 'new';
    const lastDpAmount = isLastCodNew ? Math.ceil(lastOrderedTotal * 0.5) : 0;
    const lastRemainingCod = lastOrderedTotal - lastDpAmount;
    const lastPaymentLabel = getPaymentLabel(lastPaymentMethod, lastCodCustomerType);
    const amountDueNow = isLastCodNew ? lastDpAmount : lastOrderedTotal;

    const allNotes = [
      ...lastOrderedItems.map(it => it.note).filter(Boolean),
      cartGreetingNote.trim() ? `Kartu Ucapan: "${cartGreetingNote.trim()}"` : '',
    ].filter(Boolean);

    const waText = encodeURIComponent(
      `Halo Bintang Cake and Cookies, saya sudah membuat pesanan dengan No Pesanan *#${orderSuccessMsg.id}*.\n\n` +
      `*Nama Pemesan:* ${customerName}\n` +
      `*No. WhatsApp:* ${customerPhone}\n` +
      `*Metode:* ${deliveryMode === 'pickup' ? 'Diambil ke Toko' : 'Kurir Pengantaran'}\n` +
      (deliveryMode === 'courier' && deliveryAddress ? `*Alamat Pengantaran:* ${deliveryAddress}\n` : '') +
      (deliveryMode === 'courier' && lastDistanceKm !== null
        ? `*Jarak & Ongkir:* ${lastDistanceKm} km — ${lastShippingFee === 0 ? `GRATIS (Free Ongkir ${FREE_SHIPPING_DISTANCE_KM} km)` : formatIDR(lastShippingFee)}\n`
        : '') +
      `*Jadwal:* ${lastScheduleTime}\n` +
      `*Metode Pembayaran:* ${lastPaymentLabel}\n` +
      (isLastCodNew
        ? `*DP 50% (Pelanggan Baru):* ${formatIDR(lastDpAmount)}\n*Sisa Bayar saat COD:* ${formatIDR(lastRemainingCod)}\n`
        : '') +
      `\n` +
      (allNotes.length > 0 ? `*Kartu Ucapan / Catatan:*\n${allNotes.map(n => `• ${n}`).join('\n')}\n\n` : '') +
      `*Rincian Kemasan & Produk:*\n${itemsList}\n\n` +
      `*Subtotal Kue:* ${formatIDR(itemsTotal)}\n` +
      (deliveryMode === 'courier'
        ? `*Ongkos Kirim:* ${lastShippingFee === 0 ? 'GRATIS (Free Ongkir s.d. 5 km)' : formatIDR(lastShippingFee)}\n`
        : '') +
      `*Total Tagihan:* ${formatIDR(lastOrderedTotal)}\n\n` +
      `Mohon segera diproses ya Admin Bintang Cake and Cookies. Terima kasih!`
    );

    return (
      <>
      <div className="py-10 px-4 text-center space-y-5 animate-fade-in">
        <div className="w-20 h-20 rounded-full bg-[#E3EFE3] text-[#2C6E49] flex items-center justify-center mx-auto shadow-sm">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <div className="space-y-2.5">
          <h3 className="font-serif font-bold text-xl text-[#3D2314]">
            Pesanan Berhasil Diterima!
          </h3>
          <p className="text-xs text-[#6B5749] max-w-sm mx-auto leading-relaxed">
            {orderSuccessMsg.msg}
          </p>
          <p className="text-xs font-semibold text-[#4A2810] max-w-sm mx-auto leading-relaxed bg-[#FBF3E8] border border-[#EBDCCF] rounded-2xl px-4 py-2.5">
            Lanjutkan untuk konfirmasi pemesanan ke WhatsApp (0821-5873-9760) untuk menyelesaikan pesanan.
          </p>
        </div>

        <div className="p-4 rounded-3xl bg-[#FFFDF9] border border-[#EBDCCF] max-w-sm mx-auto text-left space-y-2 text-xs">
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2">
            <span className="text-[#8C7A6B]">No. Pesanan:</span>
            <span className="font-bold text-[#4A2810]">#{orderSuccessMsg.id}</span>
          </div>
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2">
            <span className="text-[#8C7A6B]">Nama Pemesan:</span>
            <span className="font-semibold text-[#3D2314]">{customerName}</span>
          </div>
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2">
            <span className="text-[#8C7A6B]">WhatsApp:</span>
            <span className="font-semibold text-[#3D2314]">{customerPhone}</span>
          </div>
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2">
            <span className="text-[#8C7A6B]">Metode:</span>
            <span className="font-semibold text-[#3D2314]">{deliveryMode === 'pickup' ? 'Diambil ke Toko' : 'Kurir Pengantaran'}</span>
          </div>
          {deliveryMode === 'courier' && deliveryAddress && (
            <div className="flex justify-between border-b border-[#F5EFE6] pb-2">
              <span className="text-[#8C7A6B]">Alamat:</span>
              <span className="font-semibold text-[#3D2314] text-right max-w-[200px] truncate">{deliveryAddress}</span>
            </div>
          )}
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2 gap-2">
            <span className="text-[#8C7A6B] shrink-0">Jadwal:</span>
            <span className="font-semibold text-[#8B5E3C] text-right">{lastScheduleTime}</span>
          </div>
          {deliveryMode === 'courier' && lastDistanceKm !== null && (
            <div className="flex justify-between border-b border-[#F5EFE6] pb-2 gap-2">
              <span className="text-[#8C7A6B] shrink-0">Ongkir ({lastDistanceKm} km):</span>
              <span className={`font-price font-bold text-right ${lastShippingFee === 0 ? 'text-[#2C6E49]' : 'text-[#3D2314]'}`}>
                {lastShippingFee === 0 ? 'FREE ONGKIR (≤ 5 km)' : formatIDR(lastShippingFee)}
              </span>
            </div>
          )}
          <div className="flex justify-between border-b border-[#F5EFE6] pb-2 gap-2">
            <span className="text-[#8C7A6B] shrink-0">Total Tagihan:</span>
            <span className="font-price font-bold text-[#4A2810] text-right">{formatIDR(lastOrderedTotal)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8C7A6B] shrink-0">Pembayaran:</span>
            <span className="font-semibold text-[#3D2314] text-right uppercase">{lastPaymentLabel}</span>
          </div>
          {isLastCodNew && (
            <div className="pt-2 mt-1 border-t border-[#F5EFE6] space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#8C7A6B]">DP 50% (Bayar Sekarang):</span>
                <span className="font-price font-bold text-[#A03D2A]">{formatIDR(lastDpAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C7A6B]">Sisa COD (Saat Terima):</span>
                <span className="font-price font-bold text-[#3D2314]">{formatIDR(lastRemainingCod)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Kartu Pembayaran QRIS & Rekening Bank sebelum Konfirmasi ke WhatsApp */}
        {lastPaymentMethod === 'cod' && lastCodCustomerType === 'existing' ? (
          <div className="p-4 rounded-3xl bg-[#FAF5EE] border border-[#EBDCCF] max-w-sm mx-auto text-xs text-[#5C4534] space-y-1">
            <p className="font-bold text-[#3D2314]">Pembayaran COD (Pelanggan Lama)</p>
            <p className="text-[11px] leading-relaxed">
              Silakan siapkan pembayaran tunai sebesar{' '}
              <span className="font-price font-bold text-[#3D2314]">{formatIDR(lastOrderedTotal)}</span> saat pesanan diterima atau diambil di toko.
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-3xl bg-[#FFFDF9] border border-[#EBDCCF] max-w-sm mx-auto space-y-3 text-left shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="font-serif font-bold text-xs text-[#3D2314]">
                  {isLastCodNew ? 'Pembayaran DP 50% (Pelanggan Baru)' : 'Detail Pembayaran Pesanan'}
                </h4>
                <p className="text-[10.5px] text-[#8C7A6B]">
                  {isLastCodNew
                    ? 'Silakan selesaikan DP 50% sebelum mengirim konfirmasi WhatsApp:'
                    : 'Scan QRIS atau transfer ke rekening di bawah sebelum konfirmasi WhatsApp:'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5EFE6] gap-1">
              <button
                type="button"
                onClick={() => setSuccessPayView('qris')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  successPayView === 'qris'
                    ? 'bg-white text-[#3D2314] shadow-xs'
                    : 'text-[#8C7A6B] hover:text-[#3D2314]'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                Kode QRIS
              </button>
              <button
                type="button"
                onClick={() => setSuccessPayView('transfer')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  successPayView === 'transfer'
                    ? 'bg-white text-[#3D2314] shadow-xs'
                    : 'text-[#8C7A6B] hover:text-[#3D2314]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Rekening Bank
              </button>
            </div>

            {successPayView === 'qris'
              ? renderQrisBox(
                  amountDueNow,
                  isLastCodNew ? 'Pindai QRIS untuk membayar DP 50% sebesar' : 'Pindai QRIS di atas untuk melakukan pembayaran sebesar'
                )
              : renderBankBox(
                  amountDueNow,
                  isLastCodNew ? 'Silakan transfer DP 50% sebesar' : 'Silakan transfer sesuai total tagihan'
                )}
          </div>
        )}

        <div className="flex flex-col gap-2.5 max-w-sm mx-auto pt-2">
          <a
            href={`https://wa.me/${officialWaNumber}?text=${waText}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3.5 rounded-2xl bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            Konfirmasi ke WhatsApp (0821-5873-9760)
          </a>

          <button
            onClick={() => {
              setOrderSuccessMsg(null);
              setCustomerName('');
              setCustomerPhone('');
              setDeliveryAddress('');
              setDistanceInput('');
              setDistanceStatus(null);
              isManualDistanceRef.current = false;
              setPickedDate('');
              setScheduleTime('');
              setActiveTab('produk');
            }}
            className="w-full py-3 rounded-2xl bg-[#F5EFE6] hover:bg-[#EFE5D9] text-[#4A2810] font-bold text-xs transition-colors cursor-pointer"
          >
            Pesan Kue Lainnya
          </button>
        </div>
      </div>
      {renderQrisZoomModal()}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-16 px-4">
        <div className="w-20 h-20 rounded-full bg-[#F5EFE6] text-[#8C7A6B] flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <h3 className="font-serif font-bold text-lg text-[#3D2314]">
          Keranjang Belanja Kosong
        </h3>
        <p className="text-xs text-[#8C7A6B] max-w-xs mx-auto mt-1 mb-6">
          Belum ada kue lezat atau cookies favorit Anda di sini. Jelajahi katalog dan temukan kreasi manis terbaik.
        </p>
        <button
          onClick={() => setActiveTab('produk')}
          className="px-6 py-3 rounded-2xl bg-[#4A2810] text-[#FFFDF9] font-bold text-sm shadow-md hover:bg-[#341A08] transition-all cursor-pointer"
        >
          Lihat Katalog Produk
        </button>
      </div>
    );
  }

  return (
    <>
    <div className="space-y-5 pb-8">
      {/* 1. Header Banner */}
      <section className="p-4 rounded-3xl bg-gradient-to-br from-[#FFFDF9] to-[#FBF3E8] border border-[#EBDCCF] shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-[#4A2810] text-white flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <h2 className="font-serif font-bold text-base text-[#3D2314]">
              Keranjang Pesanan
            </h2>
          </div>
          <span className="text-[10px] font-bold tracking-wide uppercase px-2.5 py-1 rounded-full bg-[#FCEEE9] text-[#A03D2A] border border-[#F5C7B9]">
            {totalItems} ITEM PILIHAN
          </span>
        </div>
        <p className="text-[11px] text-[#7A6657] mt-2 leading-relaxed">
          Pastikan rincian kue artisan dan bingkisan manis Anda sudah sesuai sebelum melanjutkan pesanan.
        </p>
      </section>

      {/* 2. Items List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-serif font-bold text-base text-[#3D2314]">
            Item Pilihan Anda
          </h3>
          <span className="text-[11px] text-[#8C7A6B] font-medium">
            Rincian Pesanan
          </span>
        </div>

        {items.map((item) => (
          <div
            key={item.id}
            className="p-3.5 rounded-3xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm flex items-center gap-3"
          >
            {/* Thumbnail */}
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#F5EFE6] shrink-0">
              <img
                src={item.image}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-serif font-bold text-sm text-[#3D2314] truncate">
                    {item.name}
                  </h4>
                  <p className="text-[10px] text-[#8C7A6B] line-clamp-1 mt-0.5 font-medium">
                    {item.selectedSize || item.packageType || 'Kemasan Standar'}
                  </p>
                  {item.note && (
                    <p className="text-[9.5px] text-[#8B5E3C] mt-1 line-clamp-2 bg-[#FAF5EE] px-2 py-0.5 rounded-lg border border-[#EFE5D9]">
                      💌 {item.note}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => removeFromCart(item.id)}
                  className="text-[#A8988B] hover:text-[#A03D2A] p-1 transition-colors cursor-pointer"
                  aria-label={`Hapus ${item.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Price & Stepper */}
              <div className="flex items-center justify-between mt-2 pt-1 border-t border-[#F8F1E8]">
                <span className="font-price font-bold text-xs sm:text-sm text-[#4A2810]">
                  {formatIDR(item.price)}
                </span>

                <div className="flex items-center bg-[#F5EFE6] rounded-xl px-1.5 py-0.5 gap-2">
                  <button
                    onClick={() => updateQuantity(item.id, -1)}
                    className="w-6 h-6 rounded-lg bg-white/70 hover:bg-white text-[#4A2810] flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Kurangi jumlah"
                  >
                    <Minus className="w-3 h-3 stroke-[2.5]" />
                  </button>
                  <span className="text-xs font-bold text-[#3D2314] min-w-[16px] text-center">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQuantity(item.id, 1)}
                    className="w-6 h-6 rounded-lg bg-white/70 hover:bg-white text-[#4A2810] flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Tambah jumlah"
                  >
                    <Plus className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* 3. Ringkasan Pembayaran */}
      <section className="p-4 rounded-3xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm space-y-2.5">
        <h4 className="text-xs font-bold text-[#3D2314]">
          Ringkasan Pembayaran
        </h4>

        <div className="space-y-1.5 text-xs text-[#6B5749]">
          <div className="flex justify-between">
            <span>Subtotal ({totalItems} Item Kue)</span>
            <span className="font-price font-bold text-[#3D2314]">{formatIDR(subtotal)}</span>
          </div>
          <div className="flex justify-between items-start gap-2">
            <span>Ongkos Kirim Kurir</span>
            {deliveryMode === 'pickup' ? (
              <span className="italic text-[#8C7A6B]">Gratis (Ambil Sendiri)</span>
            ) : shippingCalc.isCalculated ? (
              <div className="text-right">
                {shippingCalc.isFree ? (
                  <span className="font-bold text-[#2C6E49]">
                    <span className="font-price line-through text-[#A8988B] font-normal mr-1">
                      {formatIDR(shippingCalc.baseRateCost)}
                    </span>
                    FREE ONGKIR ({shippingCalc.rawDistanceKm} km)
                  </span>
                ) : (
                  <span className="font-price font-bold text-[#3D2314]">
                    +{formatIDR(shippingFee)}
                  </span>
                )}
                <p className="text-[10px] text-[#8C7A6B]">
                  {shippingCalc.isFree
                    ? `Jarak ${shippingCalc.rawDistanceKm} km (Gratis s.d. ${FREE_SHIPPING_DISTANCE_KM} km)`
                    : `${shippingCalc.rawDistanceKm} km • Free ${FREE_SHIPPING_DISTANCE_KM} km + ${shippingCalc.extraKm} km × ${formatIDR(SHIPPING_RATE_PER_KM)}`}
                </p>
              </div>
            ) : (
              <span className="italic text-[#8C7A6B] text-right">
                Isi alamat / cek jarak di bawah
              </span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#F5EFE6] flex items-center justify-between">
          <div>
            <span className="block text-xs font-bold text-[#3D2314]">Total Pembayaran</span>
            <span className="text-[10px] text-[#8C7A6B]">
              {deliveryMode === 'courier' && shippingFee > 0
                ? 'Termasuk ongkos kirim & dus kemasan'
                : 'Termasuk Dus Kemasan Eksklusif'}
            </span>
          </div>
          <span className="font-price font-bold text-lg text-[#3D2314]">
            {formatIDR(grandTotal)}
          </span>
        </div>
      </section>

      {/* 4. Informasi Pemesanan (Data Pembeli Selalu Kosong pada Awal Buka) */}
      <section className="p-4 rounded-3xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#8B5E3C]" />
            <h4 className="text-xs font-bold text-[#3D2314]">Informasi Pemesan</h4>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FCEEE9] text-[#A03D2A]">
            Wajib Diisi
          </span>
        </div>

        {/* Pickup vs Courier switch */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5EFE6] gap-1">
          <button
            onClick={() => setDeliveryMode('pickup')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              deliveryMode === 'pickup'
                ? 'bg-white text-[#3D2314] shadow-sm'
                : 'text-[#8C7A6B] hover:text-[#3D2314]'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            Diambil ke Toko
          </button>
          <button
            onClick={() => setDeliveryMode('courier')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              deliveryMode === 'courier'
                ? 'bg-white text-[#3D2314] shadow-sm'
                : 'text-[#8C7A6B] hover:text-[#3D2314]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Kurir Pengiriman
          </button>
        </div>

        {/* Inputs Pembeli */}
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-[#6B5749] mb-1">
              Nama Pembeli <span className="text-[#A03D2A]">*</span>
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Masukkan nama lengkap Anda..."
              className="w-full px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] font-medium text-[#3D2314] placeholder-[#A8988B] focus:outline-none focus:border-[#4A2810]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#6B5749] mb-1">
              Nomor WhatsApp <span className="text-[#A03D2A]">*</span>
            </label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Contoh: 0812-3456-7890"
              className="w-full px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] font-medium text-[#3D2314] placeholder-[#A8988B] focus:outline-none focus:border-[#4A2810]"
            />
          </div>

          {/* Alamat Pengantaran & Kalkulator Jarak Ongkir Jika Memilih Kurir */}
          {deliveryMode === 'courier' ? (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#6B5749] mb-1">
                  Alamat Lengkap Pengantaran <span className="text-[#A03D2A]">*</span>{' '}
                  <span className="text-[10px] font-normal text-[#8B5E3C]">
                    (wajib diisi lengkap untuk perhitungan ongkos kirim)
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    isManualDistanceRef.current = false;
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Masukkan jalan, nomor rumah, RT/RW, kelurahan, dan kota..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] font-medium text-[#3D2314] placeholder-[#A8988B] focus:outline-none focus:border-[#4A2810] text-xs resize-none"
                />
              </div>

              {/* Box Hitung Jarak Google Maps & Ongkos Kirim Otomatis */}
              <div className="p-3 rounded-2xl bg-[#FAF5EE] border border-[#E8DACB] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h5 className="text-[11px] font-bold text-[#3D2314] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#A03D2A]" />
                      <span>Ongkos Kirim per Kilometer (Rp 5.000/km)</span>
                    </h5>
                    <p className="text-[10px] text-[#7A6657] leading-snug mt-0.5">
                      Titik 0: <strong>Bintang Cake &amp; Cookies</strong> ({storeOriginAddress})
                    </p>
                  </div>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-[#E3EFE3] text-[#2C6E49] shrink-0">
                    Diskon ≤ {FREE_SHIPPING_DISTANCE_KM} km
                  </span>
                </div>

                {/* Tombol Cek Jarak Otomatis, GPS, & Google Maps */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void calculateDistanceFromAddress()}
                    disabled={isCalculatingDistance}
                    className="py-1.5 px-2 rounded-xl bg-[#4A2810] hover:bg-[#341A08] disabled:bg-[#8C7A6B] text-white text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    {isCalculatingDistance ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <MapPin className="w-3 h-3" />
                    )}
                    <span>Cek Otomatis</span>
                  </button>

                  <button
                    type="button"
                    onClick={calculateDistanceFromGps}
                    disabled={isCalculatingDistance}
                    className="py-1.5 px-2 rounded-xl bg-white hover:bg-[#F3E8DA] border border-[#E8DACB] text-[#4A2810] text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>GPS Saya</span>
                  </button>

                  <a
                    href={
                      deliveryAddress.trim()
                        ? buildGoogleMapsDirectionUrl(storeOriginAddress, deliveryAddress, knownStoreCoords)
                        : buildGoogleMapsDirectionUrl(storeOriginAddress, storeOriginAddress, knownStoreCoords)
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="py-1.5 px-2 rounded-xl bg-white hover:bg-[#F3E8DA] border border-[#E8DACB] text-[#2C6E49] text-[10px] font-bold flex items-center justify-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Google Maps</span>
                  </a>
                </div>

                {distanceStatus && (
                  <p
                    className={`text-[10px] px-2.5 py-1.5 rounded-xl border leading-relaxed ${
                      distanceStatus.type === 'success'
                        ? 'bg-[#E3EFE3] border-[#C5DEC5] text-[#2C6E49] font-semibold'
                        : distanceStatus.type === 'error'
                        ? 'bg-[#FDECE8] border-[#F5C7B9] text-[#A03D2A]'
                        : 'bg-white border-[#E8DACB] text-[#6B5749]'
                    }`}
                  >
                    {distanceStatus.text}
                  </p>
                )}

                {/* Input Jarak KM (Terisi otomatis atau disesuaikan dari Google Maps) */}
                <div className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-[#E8DACB]">
                  <div className="min-w-0">
                    <label className="block text-[10.5px] font-bold text-[#3D2314]">
                      Jarak Google Maps (km) <span className="text-[#A03D2A]">*</span>
                    </label>
                    <span className="text-[9.5px] text-[#8C7A6B]">
                      ≤ 5 km GRATIS (Diskon 100%) • &gt; 5 km +Rp 5.000/km
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      inputMode="decimal"
                      value={distanceInput}
                      onChange={(e) => {
                        isManualDistanceRef.current = true;
                        setDistanceInput(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder="0"
                      className="w-20 px-2.5 py-1.5 rounded-lg bg-[#F8F3EC] border border-[#E8DACB] font-price font-bold text-xs text-right text-[#3D2314] focus:outline-none focus:border-[#4A2810]"
                    />
                    <span className="text-xs font-bold text-[#5C4534]">km</span>
                  </div>
                </div>

                {/* Rincian Otomatis Tarif & Free Ongkir 5 km */}
                {shippingCalc.isCalculated && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#E8DACB] space-y-1 text-[10.5px]">
                    <div className="flex justify-between text-[#6B5749]">
                      <span>Tarif Normal ({shippingCalc.billableDistanceKm} km × {formatIDR(SHIPPING_RATE_PER_KM)})</span>
                      <span className="font-price font-semibold text-[#3D2314]">
                        {formatIDR(shippingCalc.baseRateCost)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#2C6E49] font-semibold">
                      <span>Potongan Free Ongkir (≤ {FREE_SHIPPING_DISTANCE_KM} km)</span>
                      <span className="font-price">-{formatIDR(shippingCalc.freeShippingDiscount)}</span>
                    </div>
                    <div className="pt-1 border-t border-[#F5EFE6] flex justify-between items-center font-bold text-[#3D2314]">
                      <span>Ongkos Kirim Dikenakan</span>
                      <span className={`font-price ${shippingCalc.isFree ? 'text-[#2C6E49]' : 'text-[#A03D2A]'}`}>
                        {shippingCalc.isFree
                          ? 'FREE ONGKIR (Rp 0)'
                          : `+${formatIDR(shippingCalc.shippingFee)} (${shippingCalc.extraKm} km tambahan)`}
                      </span>
                    </div>
                    <div className="flex justify-between items-center font-bold text-[#4A2810]">
                      <span>Total Kue + Ongkir</span>
                      <span className="font-price text-xs">{formatIDR(grandTotal)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-[#FAF5EE] border border-[#E8DACB] text-[11px] text-[#5C4534] flex items-start gap-2">
              <Store className="w-4 h-4 text-[#8B5E3C] shrink-0 mt-0.5" />
              <span>
                Kue diambil langsung ke <strong>Toko Bintang Cake &amp; Cookies</strong> ({storeConfig.boutiqueAddress || 'Jl. Cikini Raya No. 42, Menteng, Jakarta Pusat'}).
              </span>
            </div>
          )}

          {/* Kotak Kartu Ucapan dengan isian kosong untuk diisi pelanggan */}
          <div className="p-3 rounded-2xl bg-[#FFFDFB] border border-[#E8DACB] space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-[11px] font-bold text-[#4A2810] flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#B87D48]" />
                <span>Kartu Ucapan (Gratis)</span>
              </label>
              <span className="text-[9.5px] text-[#8C7A6B]">
                {cartGreetingNote.length}/150
              </span>
            </div>
            <p className="text-[10px] text-[#8C7A6B]">
              Tulis pesan atau ucapan yang ingin disertakan pada kartu ucapan pesanan ini:
            </p>
            <textarea
              rows={2}
              maxLength={150}
              value={cartGreetingNote}
              onChange={(e) => setCartGreetingNote(e.target.value)}
              placeholder="Tulis ucapan kartu di sini (contoh: Selamat Ulang Tahun Sarah, semoga sehat dan sukses selalu)..."
              className="w-full px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] font-medium text-[#3D2314] placeholder-[#A8988B] focus:outline-none focus:border-[#4A2810] text-xs resize-none"
            />
          </div>

          {/* JADWAL PENGAMBILAN / PENGANTARAN: DAPAT DIISI LANGSUNG OLEH CUSTOMER */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-semibold text-[#6B5749]">
                Tanggal &amp; Jadwal {deliveryMode === 'pickup' ? 'Pengambilan' : 'Pengantaran'}{' '}
                <span className="text-[#A03D2A]">*</span>
              </label>
              <span className="text-[10px] text-[#8C7A6B]">Pilih Tanggal &amp; Waktu</span>
            </div>

            {/* Tombol Pintas Tanggal Cepat */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Hari Ini', days: 0 },
                { label: 'Besok', days: 1 },
                { label: 'Lusa', days: 2 },
              ].map((opt) => {
                const targetIso = getOffsetDateStr(opt.days);
                const isSelected = pickedDate === targetIso;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setQuickDate(opt.days)}
                    className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#4A2810] text-white border-[#4A2810]'
                        : 'bg-[#FAF5EE] hover:bg-[#F3E8DA] border-[#E8DACB] text-[#4A2810]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Input Kalender Tanggal & Pilihan Jam */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] text-[#3D2314]">
                <CalendarDays className="w-4 h-4 text-[#8C7A6B] shrink-0" />
                <input
                  type="date"
                  min={todayStr}
                  value={pickedDate}
                  onChange={(e) => {
                    setPickedDate(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  aria-label="Pilih tanggal pengantaran atau pengambilan"
                  className="w-full bg-transparent font-medium text-xs text-[#3D2314] focus:outline-none cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8F3EC] border border-[#E8DACB] text-[#3D2314]">
                <Clock className="w-4 h-4 text-[#8C7A6B] shrink-0" />
                <select
                  value={pickedTimeSlot}
                  onChange={(e) => setPickedTimeSlot(e.target.value)}
                  aria-label="Pilih waktu pengantaran atau pengambilan"
                  className="w-full bg-transparent font-medium text-xs text-[#3D2314] focus:outline-none cursor-pointer"
                >
                  <option value="10:00 - 13:00 (Pagi)">10:00 - 13:00 (Pagi)</option>
                  <option value="13:00 - 16:00 (Siang)">13:00 - 16:00 (Siang)</option>
                  <option value="16:00 - 19:00 (Sore)">16:00 - 19:00 (Sore)</option>
                  <option value="19:00 - 20:30 (Malam)">19:00 - 20:30 (Malam)</option>
                </select>
              </div>
            </div>

            {scheduleTime ? (
              <div className="p-2 rounded-xl bg-[#FAF5EE] border border-[#E8DACB] text-[11px] text-[#4A2810] font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#2C6E49] shrink-0" />
                <span>Jadwal Terpilih: <strong>{scheduleTime}</strong></span>
              </div>
            ) : (
              <p className="text-[10px] text-[#8C7A6B] italic">
                *Klik tombol cepat di atas atau pilih tanggal pengantaran pada kalender.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 5. Metode Pembayaran dengan QRIS, Rekening Bank, & COD (DP 50% Pelanggan Baru) */}
      <section className="p-4 rounded-3xl bg-[#FFFDFB] border border-[#EFE5D9] shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-[#3D2314]">
            Metode Pembayaran
          </h4>
          <span className="text-[10px] text-[#8C7A6B]">Pilih cara bayar</span>
        </div>

        <div className="space-y-2.5">
          {/* Pilihan 1: QRIS Instant */}
          <div
            onClick={() => setPaymentMethod('qris')}
            className={`p-3 rounded-2xl border transition-all cursor-pointer ${
              paymentMethod === 'qris'
                ? 'border-[#4A2810] bg-[#FAF5EE] shadow-xs'
                : 'border-[#EFE5D9] hover:bg-[#FAF5EE]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'qris'}
                  onChange={() => setPaymentMethod('qris')}
                  className="accent-[#4A2810]"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#3D2314]">QRIS Instant</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#FCEEE9] text-[#A03D2A]">
                      Otomatis
                    </span>
                  </div>
                  <p className="text-[10px] text-[#8C7A6B]">BCA, Mandiri, GoPay, OVO, ShopeePay, DANA</p>
                </div>
              </div>
              <QrCode className="w-5 h-5 text-[#4A2810]" />
            </div>

            {paymentMethod === 'qris' && (
              <div className="mt-3 pt-3 border-t border-[#E8DACB] animate-fade-in">
                {renderQrisBox(grandTotal)}
              </div>
            )}
          </div>

          {/* Pilihan 2: Transfer Bank Manual */}
          <div
            onClick={() => setPaymentMethod('transfer')}
            className={`p-3 rounded-2xl border transition-all cursor-pointer ${
              paymentMethod === 'transfer'
                ? 'border-[#4A2810] bg-[#FAF5EE] shadow-xs'
                : 'border-[#EFE5D9] hover:bg-[#FAF5EE]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'transfer'}
                  onChange={() => setPaymentMethod('transfer')}
                  className="accent-[#4A2810]"
                />
                <div>
                  <span className="text-xs font-bold text-[#3D2314]">Transfer Bank Manual</span>
                  <p className="text-[10px] text-[#8C7A6B]">{storeConfig.bankName || 'BRI (Bank Rakyat Indonesia)'}</p>
                </div>
              </div>
              <Building2 className="w-5 h-5 text-[#8C7A6B]" />
            </div>

            {paymentMethod === 'transfer' && (
              <div className="mt-3 pt-3 border-t border-[#E8DACB] animate-fade-in">
                {renderBankBox(grandTotal)}
              </div>
            )}
          </div>

          {/* Pilihan 3: COD (Cash on Delivery) dengan DP 50% khusus Pelanggan Baru */}
          <div
            onClick={() => setPaymentMethod('cod')}
            className={`p-3 rounded-2xl border transition-all cursor-pointer ${
              paymentMethod === 'cod'
                ? 'border-[#4A2810] bg-[#FAF5EE] shadow-xs'
                : 'border-[#EFE5D9] hover:bg-[#FAF5EE]/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="accent-[#4A2810]"
                />
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#3D2314]">COD (Cash on Delivery)</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#FFF0D4] text-[#A26510]">
                      DP 50% Pelanggan Baru
                    </span>
                  </div>
                  <p className="text-[10px] text-[#8C7A6B]">Pelanggan baru DP 50% • Pelanggan lama bayar saat terima</p>
                </div>
              </div>
              <Banknote className={`w-5 h-5 shrink-0 ${paymentMethod === 'cod' ? 'text-[#4A2810]' : 'text-[#8C7A6B]'}`} />
            </div>

            {paymentMethod === 'cod' && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-3 pt-3 border-t border-[#E8DACB] space-y-2.5 animate-fade-in text-xs cursor-default"
              >
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFE5D9] gap-1">
                  <button
                    type="button"
                    onClick={() => setCodCustomerType('new')}
                    className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                      codCustomerType === 'new'
                        ? 'bg-[#4A2810] text-white shadow-xs'
                        : 'text-[#5C4534] hover:text-[#3D2314]'
                    }`}
                  >
                    Pelanggan Baru (DP 50%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodCustomerType('existing')}
                    className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                      codCustomerType === 'existing'
                        ? 'bg-[#4A2810] text-white shadow-xs'
                        : 'text-[#5C4534] hover:text-[#3D2314]'
                    }`}
                  >
                    Pelanggan Lama
                  </button>
                </div>

                {codCustomerType === 'new' ? (
                  <div className="space-y-2.5">
                    <div className="p-2.5 rounded-xl bg-white border border-[#E8DACB] space-y-1 text-[11px]">
                      <p className="text-[10.5px] font-bold text-[#A03D2A]">
                        Khusus Pelanggan Baru: Wajib DP 50% terlebih dahulu
                      </p>
                      <div className="flex justify-between text-[#6B5749]">
                        <span>DP 50% (Bayar via QRIS / Rekening):</span>
                        <span className="font-price font-bold text-[#A03D2A]">
                          {formatIDR(Math.ceil(grandTotal * 0.5))}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#6B5749]">
                        <span>Sisa Bayar Tunai saat Terima (COD):</span>
                        <span className="font-price font-bold text-[#3D2314]">
                          {formatIDR(grandTotal - Math.ceil(grandTotal * 0.5))}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 p-1 rounded-xl bg-white border border-[#E8DACB] gap-1">
                      <button
                        type="button"
                        onClick={() => setDpPayVia('qris')}
                        className={`py-1 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          dpPayVia === 'qris' ? 'bg-[#FAF5EE] text-[#4A2810] border border-[#E8DACB]' : 'text-[#8C7A6B]'
                        }`}
                      >
                        <QrCode className="w-3 h-3" />
                        Bayar DP via QRIS
                      </button>
                      <button
                        type="button"
                        onClick={() => setDpPayVia('transfer')}
                        className={`py-1 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          dpPayVia === 'transfer' ? 'bg-[#FAF5EE] text-[#4A2810] border border-[#E8DACB]' : 'text-[#8C7A6B]'
                        }`}
                      >
                        <Building2 className="w-3 h-3" />
                        Bayar DP via Rekening
                      </button>
                    </div>

                    {dpPayVia === 'qris'
                      ? renderQrisBox(Math.ceil(grandTotal * 0.5), 'Pindai QRIS untuk membayar DP 50% sebesar')
                      : renderBankBox(Math.ceil(grandTotal * 0.5), 'Silakan transfer DP 50% sebesar')}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-white border border-[#E8DACB] text-[10.5px] text-[#5C4534] leading-relaxed">
                    Khusus pelanggan lama, pembayaran dilakukan secara tunai penuh saat pesanan diterima atau diambil di toko sebesar{' '}
                    <span className="font-price font-bold text-[#3D2314]">{formatIDR(grandTotal)}</span>.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Action Button & Validasi */}
      <div className="space-y-2.5">
        {validationError && (
          <div className="p-3 rounded-2xl bg-[#FDECE8] border border-[#F5C7B9] text-[#A03D2A] text-xs font-semibold flex items-center gap-2 animate-shake">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Ringkasan Cepat Total Sebelum Tombol Pesan */}
        <div className="p-3 rounded-2xl bg-[#FAF5EE] border border-[#E8DACB] flex items-center justify-between text-xs">
          <div>
            <span className="text-[10.5px] text-[#8C7A6B] block">
              Total yang Harus Dibayar
              {deliveryMode === 'courier' && shippingCalc.isCalculated
                ? shippingFee > 0
                  ? ` (Termasuk Ongkir ${formatIDR(shippingFee)})`
                  : ' (Free Ongkir ≤ 5 km)'
                : ''}
            </span>
            <span className="font-price font-bold text-sm text-[#3D2314]">
              {formatIDR(grandTotal)}
            </span>
          </div>
          {paymentMethod === 'cod' && codCustomerType === 'new' && (
            <div className="text-right">
              <span className="text-[10px] text-[#A03D2A] block font-semibold">DP 50% Sekarang</span>
              <span className="font-price font-bold text-xs text-[#A03D2A]">
                {formatIDR(Math.ceil(grandTotal * 0.5))}
              </span>
            </div>
          )}
        </div>

        <button
          onClick={handleCheckout}
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-2xl bg-[#4A2810] hover:bg-[#341A08] disabled:bg-[#8C7A6B] text-[#FFFDF9] font-bold text-sm shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#EAD1B6]" />
              <span>Memproses Pesanan...</span>
            </>
          ) : (
            <>
              <span>Lanjutkan Pemesanan</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
    {renderQrisZoomModal()}
    </>
  );
};
