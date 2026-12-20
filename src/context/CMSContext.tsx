import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { Product, HeroSlide } from '../types';
import { INITIAL_PRODUCTS } from '../data/mockData';
import {
  supabase,
  isSupabaseConfigured,
  getSupabaseCredentials,
  saveSupabaseCredentials,
  reinitSupabaseClient
} from '../lib/supabase';
import {
  OrderRecord,
  fetchOrders,
  updateOrderStatusInDb,
  updateOrderScheduleInDb,
  deleteOrderFromDb
} from '../lib/database';
import {
  fetchCloudStoreData,
  pushCloudStoreData
} from '../lib/cloudSync';

export interface CustomerReview {
  id: string;
  name: string;
  comment: string;
  rating: number;
  favoriteProduct?: string;
  date: string;
}

export interface StoreConfig {
  logoImage?: string;
  heroTag: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
  heroSlides?: HeroSlide[];
  // Promo / Flash Sale
  isPromoActive: boolean;
  promoTag: string;
  promoTitle: string;
  promoSubtitle: string;
  promoDiscount: string;
  // Info Toko & Profil
  boutiqueTitle: string;
  boutiqueSubtitle: string;
  boutiqueStatus: string;
  boutiqueAddress: string;
  storeLatitude?: number;
  storeLongitude?: number;
  boutiqueHours: string;
  boutiqueHoursWeekend: string;
  whatsappNumber: string;
  // Tipografi & Gaya Font
  fontFamily: 'serif' | 'sans' | 'classic' | 'playfair';
  fontWeight: 'normal' | 'semibold' | 'bold' | 'extrabold';
  fontStyle: 'normal' | 'italic';
  fontSizeScale: 'normal' | 'large' | 'xlarge';
  // Ulasan Pelanggan
  customerReviews: CustomerReview[];
  // Pengaturan Gambar Kemasan Wadah (Cookies & Lidah Kucing)
  packagingImages?: {
    minipack?: string;
    ekopack?: string;
    mika?: string;
    kaca?: string;
    bundar?: string;
    persegi?: string;
  };
  // Pengaturan Pembayaran (QRIS & Transfer Bank)
  qrisImage?: string;
  qrisCode?: string;
  bankName: string;
  bankAccount: string;
}

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-1',
    image: '',
    tag: 'PARTNER TO ENJOY YOUR DAY',
    title: 'Bintang Cake & Cookies',
    subtitle: 'Rayakan setiap kebersamaan berharga dengan kreasi kue lembut dan kue kering mentega Wijsman premium.',
  },
  {
    id: 'slide-2',
    image: '',
    tag: 'PARCEL & HAMPERS MEWAH',
    title: 'Bingkisan Spesial Hari Istimewa',
    subtitle: 'Hampers eksklusif dengan pilihan hardbox mewah, kartu ucapan kustom, dan aneka toples cookies favorit.',
  },
  {
    id: 'slide-3',
    image: '',
    tag: 'FRESHLY BAKED EVERYDAY',
    title: 'Artisan Cake & Vanilla Cheese',
    subtitle: 'Tekstur lembut berpadu keju creamy dan aroma vanilla wangi tanpa bahan pengawet.',
  },
  {
    id: 'slide-4',
    image: '',
    tag: 'RESEP WARISAN OTENTIK',
    title: 'Lidah Kucing Keju Wijsman',
    subtitle: 'Renyah garing keju Edam Belanda dan mentega Wijsman murni yang meleleh di lidah.',
  },
  {
    id: 'slide-5',
    image: '',
    tag: 'FUDGY CHOCOLATE SERIES',
    title: 'Fudgy Brownies Mix Topping',
    subtitle: 'Cokelat pekat Belgia dengan limpahan almond, parutan keju, dan lotus biscoff yang menggugah selera.',
  },
];

export const ensure5HeroSlides = (slides?: HeroSlide[], fallbackHeroImage?: string): HeroSlide[] => {
  const cleanFallback = fallbackHeroImage && !fallbackHeroImage.includes('unsplash.com') ? fallbackHeroImage : '';
  const baseSlides: HeroSlide[] = [
    {
      id: 'slide-1',
      image: cleanFallback,
      tag: 'PARTNER TO ENJOY YOUR DAY',
      title: 'Bintang Cake & Cookies',
      subtitle: 'Rayakan setiap kebersamaan berharga dengan kreasi kue lembut dan kue kering mentega Wijsman premium.',
    },
    {
      id: 'slide-2',
      image: '',
      tag: 'PARCEL & HAMPERS MEWAH',
      title: 'Bingkisan Spesial Hari Istimewa',
      subtitle: 'Hampers eksklusif dengan pilihan hardbox mewah, kartu ucapan kustom, dan aneka toples cookies favorit.',
    },
    {
      id: 'slide-3',
      image: '',
      tag: 'FRESHLY BAKED EVERYDAY',
      title: 'Artisan Cake & Vanilla Cheese',
      subtitle: 'Tekstur lembut berpadu keju creamy dan aroma vanilla wangi tanpa bahan pengawet.',
    },
    {
      id: 'slide-4',
      image: '',
      tag: 'RESEP WARISAN OTENTIK',
      title: 'Lidah Kucing Keju Wijsman',
      subtitle: 'Renyah garing keju Edam Belanda dan mentega Wijsman murni yang meleleh di lidah.',
    },
    {
      id: 'slide-5',
      image: '',
      tag: 'FUDGY CHOCOLATE SERIES',
      title: 'Fudgy Brownies Mix Topping',
      subtitle: 'Cokelat pekat Belgia dengan limpahan almond, parutan keju, dan lotus biscoff yang menggugah selera.',
    },
  ];

  if (!slides || slides.length === 0) return baseSlides;
  const res = [...slides];
  for (let i = 0; i < 5; i++) {
    if (!res[i]) {
      res[i] = baseSlides[i];
    } else {
      const cleanImg = res[i].image && !res[i].image.includes('unsplash.com') ? res[i].image : '';
      res[i] = {
        ...baseSlides[i],
        ...res[i],
        image: cleanImg || (i === 0 ? cleanFallback : ''),
      };
    }
  }
  return res.slice(0, 5);
};

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  logoImage: '',
  heroTag: 'PARTNER TO ENJOY YOUR DAY',
  heroTitle: 'Bintang Cake',
  heroSubtitle: 'Rayakan setiap kebersamaan berharga dengan kreasi kue lembut dan kue kering mentega Wijsman premium.',
  heroImage: '',
  heroSlides: DEFAULT_HERO_SLIDES,
  // Promo / Flash Sale
  isPromoActive: true,
  promoTag: '⚡ FLASH SALE • Berakhir 2 hari lagi',
  promoTitle: 'Dapatkan Souvenir Cantik',
  promoSubtitle: 'Dapatkan Souvenir Cantik setiap Pembelian sejumlah Rp 750.000',
  promoDiscount: 'Rp 5.000',
  // Info Toko & Profil
  boutiqueTitle: 'Bintang Cake & Cookies',
  boutiqueSubtitle: 'Artisan Cake, Brownies & Wijsman Butter Cookies',
  boutiqueStatus: 'Toko Buka • Melayani Pesanan',
  boutiqueAddress: 'Jl. Cikini Raya No. 42, Menteng, Jakarta Pusat',
  boutiqueHours: '09:00 - 20:00 WITA',
  boutiqueHoursWeekend: '10:00 - 18:00 WITA',
  whatsappNumber: '0821-5873-9760',
  // Tipografi
  fontFamily: 'playfair',
  fontWeight: 'normal',
  fontStyle: 'normal',
  fontSizeScale: 'normal',
  // Ulasan Pelanggan (dimulai kosong, diisi ulasan asli pelanggan)
  customerReviews: [],
  // Pengaturan Gambar Kemasan Default (Bersih tanpa bawaan Unsplash)
  packagingImages: {
    minipack: '',
    ekopack: '',
    mika: '',
    bundar: '',
    persegi: '',
    kaca: '',
  },
  // Pengaturan Pembayaran
  qrisImage: '',
  qrisCode: 'NMID: ID1024344350474 - Bintang Cake & Cookies',
  bankName: 'BRI (Bank Rakyat Indonesia)',
  bankAccount: '062901777777536 a/n Inneke Sulistyanti',
};

interface CMSContextType {
  isAdminLoggedIn: boolean;
  isCMSOpen: boolean;
  isInitialLoading: boolean;
  openCMS: () => void;
  closeCMS: () => void;
  openCMSToEditProduct: (p: Product) => void;
  openCMSToAddProduct: (category?: string) => void;
  editingProductTarget: Product | null;
  setEditingProductTarget: (p: Product | null) => void;
  targetAddCategory: string | null;
  setTargetAddCategory: (cat: string | null) => void;
  loginAdmin: (user: string, pass: string) => boolean;
  logoutAdmin: () => void;
  products: Product[];
  storeConfig: StoreConfig;
  updateStoreConfig: (config: Partial<StoreConfig>) => Promise<void>;
  addProduct: (product: Omit<Product, 'id'>) => Promise<void>;
  updateProduct: (id: string, product: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addCustomerReview: (review: Omit<CustomerReview, 'id' | 'date'>) => Promise<CustomerReview>;
  deleteCustomerReview: (id: string) => Promise<void>;
  syncAllToCloud: () => Promise<void>;
  resetToDefault: () => void;
  isSyncing: boolean;
  syncNotice: string | null;
  // Pesanan Pelanggan (Khusus Admin)
  orders: OrderRecord[];
  refreshOrders: () => Promise<void>;
  updateOrderStatus: (orderId: string, status: OrderRecord['status']) => Promise<void>;
  updateOrderSchedule: (orderId: string, scheduleTime: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  // Pengaturan Urutan Etalase Produk
  moveProduct: (productId: string, direction: 'up' | 'down' | 'top' | 'bottom') => Promise<void>;
  reorderProducts: (newProducts: Product[]) => Promise<void>;
  // Konfigurasi Kredensial Supabase
  supabaseUrl: string;
  supabaseAnonKey: string;
  updateSupabaseCredentials: (url: string, key: string) => void;
}

const CMSContext = createContext<CMSContextType | undefined>(undefined);

// Helper migrasi: Jika storeConfig.packagingImages berisi foto custom (misal Sagu Keju yang diunggah sebelumnya),
// amankan foto tersebut khusus ke produk Sagu Keju (jika belum punya), dan netralkan storeConfig.packagingImages
// agar produk cookies lain (seperti Peanut Cookies) TIDAK ikut tertular/terkunci foto Sagu Keju.
function autoMigratePackagingImages(
  productsList: Product[],
  config: StoreConfig
): { products: Product[]; storeConfig: StoreConfig } {
  const cfgPkg = config.packagingImages;
  if (!cfgPkg) return { products: productsList, storeConfig: config };

  const isCustomMinipack = Boolean(cfgPkg.minipack && !cfgPkg.minipack.includes('unsplash.com'));
  const isCustomEkopack = Boolean(cfgPkg.ekopack && !cfgPkg.ekopack.includes('unsplash.com'));
  const isCustomMika = Boolean(cfgPkg.mika && !cfgPkg.mika.includes('unsplash.com'));
  const isCustomBundar = Boolean(cfgPkg.bundar && !cfgPkg.bundar.includes('unsplash.com'));
  const isCustomPersegi = Boolean(cfgPkg.persegi && !cfgPkg.persegi.includes('unsplash.com'));
  const isCustomKaca = Boolean(cfgPkg.kaca && !cfgPkg.kaca.includes('unsplash.com'));

  if (isCustomMinipack || isCustomEkopack || isCustomMika || isCustomBundar || isCustomPersegi || isCustomKaca) {
    const saguIndex = productsList.findIndex((p) => p.name.toLowerCase().includes('sagu keju'));
    let updatedProducts = [...productsList];
    if (saguIndex !== -1 && !updatedProducts[saguIndex].packagingImages) {
      updatedProducts[saguIndex] = {
        ...updatedProducts[saguIndex],
        packagingImages: {
          minipack: isCustomMinipack ? cfgPkg.minipack : undefined,
          ekopack: isCustomEkopack ? cfgPkg.ekopack : undefined,
          mika: isCustomMika ? cfgPkg.mika : undefined,
          bundar: isCustomBundar ? cfgPkg.bundar : undefined,
          persegi: isCustomPersegi ? cfgPkg.persegi : undefined,
          kaca: isCustomKaca ? cfgPkg.kaca : undefined,
        },
      };
    }
    const cleanConfig: StoreConfig = {
      ...config,
      packagingImages: { ...DEFAULT_STORE_CONFIG.packagingImages },
    };
    return { products: updatedProducts, storeConfig: cleanConfig };
  }

  return { products: productsList, storeConfig: config };
}

const REVIEWS_SYNC_KEY = 'bintang_customer_reviews_sync';

function readLocalReviewsSync(): { reviews: CustomerReview[]; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(REVIEWS_SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.reviews)) {
      return {
        reviews: parsed.reviews,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeLocalReviewsSync(reviews: CustomerReview[]) {
  try {
    localStorage.setItem(REVIEWS_SYNC_KEY, JSON.stringify({ reviews, updatedAt: Date.now() }));
  } catch {
    // Ignore storage write errors
  }
}

export const CMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    return localStorage.getItem('bintang_cms_admin') === 'true';
  });

  const [isCMSOpen, setIsCMSOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);

  // Target edit & add produk langsung dari Katalog
  const [editingProductTarget, setEditingProductTarget] = useState<Product | null>(null);
  const [targetAddCategory, setTargetAddCategory] = useState<string | null>(null);

  // Kredensial Supabase di Konfigurasi CMS
  const initialCreds = getSupabaseCredentials();
  const [supabaseUrl, setSupabaseUrl] = useState(initialCreds.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(initialCreds.anonKey);

  // Pesanan Pelanggan
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  // Inisialisasi awal produk & konfigurasi toko dengan auto-migrasi kemasan per-produk
  const initialData = useMemo(() => {
    let rawConfig: StoreConfig = DEFAULT_STORE_CONFIG;
    const savedConfig = localStorage.getItem('bintang_store_config');
    if (savedConfig) {
      try {
        const parsed = JSON.parse(savedConfig);
        if (parsed.boutiqueStatus) {
          parsed.boutiqueStatus = parsed.boutiqueStatus.replace(/butik/gi, 'Toko');
        }
        const cleanPackaging: Record<string, string> = {};
        if (parsed.packagingImages) {
          Object.entries(parsed.packagingImages).forEach(([k, v]) => {
            if (typeof v === 'string' && !v.includes('unsplash.com')) {
              cleanPackaging[k] = v;
            }
          });
        }
        const cleanHeroImg = (parsed.heroImage && !parsed.heroImage.includes('unsplash.com')) ? parsed.heroImage : '';
        const cleanQris = (parsed.qrisImage && !parsed.qrisImage.includes('unsplash.com')) ? parsed.qrisImage : '';
        const isLegacyDummyBank = parsed.bankAccount?.includes('8210-9876-5432');
        const localReviewsSync = readLocalReviewsSync();
        rawConfig = {
          ...DEFAULT_STORE_CONFIG,
          ...parsed,
          bankName: isLegacyDummyBank ? DEFAULT_STORE_CONFIG.bankName : (parsed.bankName || DEFAULT_STORE_CONFIG.bankName),
          bankAccount: isLegacyDummyBank ? DEFAULT_STORE_CONFIG.bankAccount : (parsed.bankAccount || DEFAULT_STORE_CONFIG.bankAccount),
          heroImage: cleanHeroImg,
          qrisImage: cleanQris,
          heroSlides: ensure5HeroSlides(parsed.heroSlides, cleanHeroImg),
          boutiqueStatus: parsed.boutiqueStatus?.replace(/butik/gi, 'Toko') || DEFAULT_STORE_CONFIG.boutiqueStatus,
          packagingImages: cleanPackaging,
          customerReviews: localReviewsSync ? localReviewsSync.reviews : (Array.isArray(parsed.customerReviews) ? parsed.customerReviews : []),
        };
      } catch (e) {
        console.error(e);
      }
    } else {
      const localReviewsSync = readLocalReviewsSync();
      if (localReviewsSync) {
        rawConfig = { ...DEFAULT_STORE_CONFIG, customerReviews: localReviewsSync.reviews };
      }
    }

    let rawProducts: Product[] = INITIAL_PRODUCTS;
    const savedProducts = localStorage.getItem('bintang_products');
    if (savedProducts) {
      try {
        rawProducts = JSON.parse(savedProducts);
      } catch (e) {
        console.error(e);
      }
    }

    // Pastikan Bingkisan Spesial A & B selalu lengkap tersedia dengan 3 pilihan
    if (!rawProducts.some(p => p.name.toLowerCase().includes('bingkisan a') || p.name.toLowerCase().includes('spesial a'))) {
      const prodA = INITIAL_PRODUCTS.find(p => p.id === 'prod-hampers-a');
      if (prodA) {
        const idxB = rawProducts.findIndex(p => p.name.toLowerCase().includes('bingkisan'));
        if (idxB !== -1) {
          rawProducts.splice(idxB, 0, prodA);
        } else {
          rawProducts.push(prodA);
        }
      }
    }
    const idxB = rawProducts.findIndex(p => p.name.toLowerCase().includes('bingkisan') && p.name.toLowerCase().includes('b'));
    if (idxB !== -1 && (!rawProducts[idxB].sizes || rawProducts[idxB].sizes!.length < 3)) {
      const defaultB = INITIAL_PRODUCTS.find(p => p.id === 'prod-7');
      if (defaultB && defaultB.sizes) {
        rawProducts[idxB] = {
          ...rawProducts[idxB],
          sizes: defaultB.sizes,
        };
      }
    }

    return autoMigratePackagingImages(rawProducts, rawConfig);
  }, []);

  const [storeConfig, setStoreConfig] = useState<StoreConfig>(initialData.storeConfig);
  const [products, setProducts] = useState<Product[]>(initialData.products);
  const storeConfigRef = useRef<StoreConfig>(initialData.storeConfig);
  const productsRef = useRef<Product[]>(initialData.products);
  const ordersRef = useRef<OrderRecord[]>([]);

  useEffect(() => {
    storeConfigRef.current = storeConfig;
  }, [storeConfig]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  // Muat pesanan saat CMS dibuka atau saat login
  const refreshOrders = async () => {
    const loaded = await fetchOrders();
    setOrders(loaded);
  };

  useEffect(() => {
    if (isAdminLoggedIn) {
      refreshOrders();
    }
  }, [isAdminLoggedIn]);

  // SINKRONISASI DATA TOKO & PRODUK DARI CLOUD KE SEMUA PERANGKAT (HP, LAPTOP, DESKTOP)
  // Menghilangkan tampilan dasar berkedip (FOUC) saat dibuka pertama kali
  useEffect(() => {
    let isMounted = true;

    async function loadCloudData() {
      let cloudUpdatedAt = 0;
      const localReviewsSync = readLocalReviewsSync();

      try {
        // 1. Ambil data termutakhir dari Cloud Store (GitHub Cloud JSON)
        const cloudData = await fetchCloudStoreData();
        if (cloudData && cloudData.products && cloudData.products.length > 0) {
          cloudUpdatedAt = cloudData.updatedAt ? Date.parse(cloudData.updatedAt) || 0 : 0;
          if (isMounted) {
            const cleanPackaging: Record<string, string> = {};
            if (cloudData.storeConfig?.packagingImages) {
              Object.entries(cloudData.storeConfig.packagingImages).forEach(([k, v]) => {
                if (typeof v === 'string' && !v.includes('unsplash.com')) {
                  cleanPackaging[k] = v;
                }
              });
            }
            const cleanHeroImg = (cloudData.storeConfig?.heroImage && !cloudData.storeConfig.heroImage.includes('unsplash.com')) 
              ? cloudData.storeConfig.heroImage : '';
            const cleanQris = (cloudData.storeConfig?.qrisImage && !cloudData.storeConfig.qrisImage.includes('unsplash.com')) 
              ? cloudData.storeConfig.qrisImage : '';

            // Pertahankan perubahan ulasan lokal terbaru jika cache CDN cloud belum mengejar timestamp lokal
            const resolvedReviews =
              localReviewsSync && localReviewsSync.updatedAt > cloudUpdatedAt
                ? localReviewsSync.reviews
                : (Array.isArray(cloudData.storeConfig?.customerReviews) ? cloudData.storeConfig.customerReviews : []);

            const rawConfig = {
              ...DEFAULT_STORE_CONFIG,
              ...cloudData.storeConfig,
              heroImage: cleanHeroImg,
              qrisImage: cleanQris,
              packagingImages: cleanPackaging,
              heroSlides: ensure5HeroSlides(cloudData.storeConfig?.heroSlides, cleanHeroImg),
              customerReviews: resolvedReviews,
            };
            const migrated = autoMigratePackagingImages(cloudData.products, rawConfig);
            productsRef.current = migrated.products;
            storeConfigRef.current = migrated.storeConfig;
            setProducts(migrated.products);
            setStoreConfig(migrated.storeConfig);
            try {
              localStorage.setItem('bintang_products', JSON.stringify(migrated.products));
              localStorage.setItem('bintang_store_config', JSON.stringify(migrated.storeConfig));
            } catch (e) {
              console.warn(e);
            }
          }
        }
      } catch (err) {
        console.warn('Gagal fetch cloud store data:', err);
      }

      // 2. Ambil dari Supabase jika database Supabase sudah diinisialisasi
      if (isSupabaseConfigured()) {
        try {
          const { data: storeData } = await supabase
            .from('store_settings')
            .select('config, updated_at')
            .eq('id', 'bintang_store')
            .single();

          if (storeData && storeData.config && isMounted) {
            const incoming = storeData.config as Partial<StoreConfig>;
            const sbUpdatedAt = storeData.updated_at ? Date.parse(storeData.updated_at) || 0 : 0;
            const latestKnownAt = Math.max(cloudUpdatedAt, localReviewsSync?.updatedAt || 0);

            setStoreConfig((prev) => ({
              ...prev,
              ...incoming,
              // Jangan timpa QRIS, rekening, logo, atau foto hero yang sudah ada dengan string kosong / placeholder
              logoImage: incoming.logoImage && !incoming.logoImage.includes('unsplash.com') ? incoming.logoImage : prev.logoImage,
              heroImage: incoming.heroImage && !incoming.heroImage.includes('unsplash.com') ? incoming.heroImage : prev.heroImage,
              qrisImage: incoming.qrisImage && !incoming.qrisImage.includes('unsplash.com') ? incoming.qrisImage : prev.qrisImage,
              qrisCode: incoming.qrisCode?.trim() ? incoming.qrisCode : prev.qrisCode,
              bankName: incoming.bankName?.trim() ? incoming.bankName : prev.bankName,
              bankAccount: incoming.bankAccount?.trim() ? incoming.bankAccount : prev.bankAccount,
              heroSlides: ensure5HeroSlides(
                incoming.heroSlides && incoming.heroSlides.some(s => s.image && !s.image.includes('unsplash.com'))
                  ? incoming.heroSlides
                  : prev.heroSlides,
                incoming.heroImage && !incoming.heroImage.includes('unsplash.com') ? incoming.heroImage : prev.heroImage
              ),
              customerReviews:
                Array.isArray(incoming.customerReviews) && sbUpdatedAt > latestKnownAt
                  ? incoming.customerReviews
                  : prev.customerReviews,
            }));
          }

          const { data: prodData, error: prodErr } = await supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: true });

          if (!prodErr && prodData && prodData.length > 0 && isMounted) {
            const mapped: Product[] = prodData.map((item) => ({
              id: item.id,
              name: item.name,
              category: item.category_id as any,
              packageType: item.package_type,
              price: Number(item.price),
              rating: Number(item.rating || 5.0),
              reviewCount: item.review_count || '0',
              badge: item.badge,
              image: item.image_url,
              description: item.description,
              sizes: item.sizes,
              packagingImages: item.packaging_images || undefined,
            }));
            setProducts(mapped);
          }
        } catch (err) {
          console.warn('Supabase DB info:', err);
        }
      }

      if (isMounted) {
        setIsInitialLoading(false);
      }
    }

    loadCloudData();

    // Fallback timer maksimal 800ms agar aplikasi langsung tampil lancar
    const timeout = setTimeout(() => {
      if (isMounted) {
        setIsInitialLoading(false);
      }
    }, 800);

    return () => {
      isMounted = false;
      clearTimeout(timeout);
    };
  }, []);

  const openCMS = () => {
    setIsCMSOpen(true);
    refreshOrders();
  };

  const openCMSToEditProduct = (p: Product) => {
    setEditingProductTarget(p);
    setIsCMSOpen(true);
  };

  const openCMSToAddProduct = (category?: string) => {
    setTargetAddCategory(category || 'cookies');
    setEditingProductTarget(null);
    setIsCMSOpen(true);
  };
  
  const closeCMS = () => {
    setIsCMSOpen(false);
    setEditingProductTarget(null);
    setTargetAddCategory(null);
  };

  const loginAdmin = (user: string, pass: string): boolean => {
    if (user.trim() === 'bintang' && pass === 'nadine13') {
      setIsAdminLoggedIn(true);
      localStorage.setItem('bintang_cms_admin', 'true');
      refreshOrders();
      return true;
    }
    return false;
  };

  const logoutAdmin = () => {
    setIsAdminLoggedIn(false);
    localStorage.removeItem('bintang_cms_admin');
  };

  // Helper sinkronisasi config secara aman (tanpa memblokir UI ulasan)
  const persistStoreConfig = async (next: StoreConfig, showNotice = true) => {
    storeConfigRef.current = next;
    try {
      localStorage.setItem('bintang_store_config', JSON.stringify(next));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }

    const syncTasks: Promise<any>[] = [
      pushCloudStoreData({
        storeConfig: next,
        products: productsRef.current,
        orders: ordersRef.current,
      }),
    ];

    if (isSupabaseConfigured()) {
      syncTasks.push(
        Promise.resolve(
          supabase.from('store_settings').upsert({
            id: 'bintang_store',
            config: next,
            updated_at: new Date().toISOString()
          })
        ).catch((e) => console.warn('Supabase store_settings info:', e))
      );
    }

    await Promise.allSettled(syncTasks);

    if (showNotice) {
      setSyncNotice('Pengaturan toko tersimpan & tersinkronisasi ke seluruh perangkat!');
      setTimeout(() => setSyncNotice(null), 3500);
    }
  };

  // Simpan Store Config lokal DAN ke Cloud (Langsung sinkron ke seluruh HP/laptop pembeli)
  const updateStoreConfig = async (config: Partial<StoreConfig>) => {
    setIsSyncing(true);
    const next = { ...storeConfigRef.current, ...config };
    setStoreConfig(next);
    await persistStoreConfig(next, true);
    setIsSyncing(false);
  };

  const addProduct = async (productData: Omit<Product, 'id'>) => {
    setIsSyncing(true);
    const newId = `prod-${Date.now()}`;
    const newProduct: Product = {
      ...productData,
      id: newId,
    };

    const nextProducts = [newProduct, ...products];
    setProducts(nextProducts);
    
    localStorage.setItem('bintang_has_custom_edits', 'true');
    try {
      localStorage.setItem('bintang_products', JSON.stringify(nextProducts));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }

    // Sinkronisasi otomatis ke Cloud
    await pushCloudStoreData({
      storeConfig,
      products: nextProducts,
      orders,
    });

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('products').insert({
          id: newId,
          name: newProduct.name,
          category_id: newProduct.category,
          package_type: newProduct.packageType,
          price: newProduct.price,
          rating: newProduct.rating,
          review_count: String(newProduct.reviewCount),
          badge: newProduct.badge,
          image_url: newProduct.image,
          description: newProduct.description,
          sizes: newProduct.sizes,
          packaging_images: newProduct.packagingImages,
        });
      } catch (e) {
        console.warn('Supabase products info:', e);
      }
    }

    setIsSyncing(false);
    setSyncNotice(`Produk "${newProduct.name}" berhasil ditambahkan & tersinkron ke semua HP!`);
    setTimeout(() => setSyncNotice(null), 3500);
  };

  const updateProduct = async (id: string, updatedFields: Partial<Product>) => {
    setIsSyncing(true);
    const nextProducts = products.map((p) => (p.id === id ? { ...p, ...updatedFields } : p));
    setProducts(nextProducts);
    
    localStorage.setItem('bintang_has_custom_edits', 'true');
    try {
      localStorage.setItem('bintang_products', JSON.stringify(nextProducts));
    } catch (e) {
      console.warn('LocalStorage quota handling:', e);
    }

    // Sinkronisasi otomatis ke Cloud
    await pushCloudStoreData({
      storeConfig,
      products: nextProducts,
      orders,
    });

    if (isSupabaseConfigured()) {
      try {
        const updatePayload: Record<string, any> = {};
        if (updatedFields.name !== undefined) updatePayload.name = updatedFields.name;
        if (updatedFields.category !== undefined) updatePayload.category_id = updatedFields.category;
        if (updatedFields.packageType !== undefined) updatePayload.package_type = updatedFields.packageType;
        if (updatedFields.price !== undefined) updatePayload.price = updatedFields.price;
        if (updatedFields.rating !== undefined) updatePayload.rating = updatedFields.rating;
        if (updatedFields.reviewCount !== undefined) updatePayload.review_count = String(updatedFields.reviewCount);
        if (updatedFields.badge !== undefined) updatePayload.badge = updatedFields.badge;
        if (updatedFields.image !== undefined) updatePayload.image_url = updatedFields.image;
        if (updatedFields.description !== undefined) updatePayload.description = updatedFields.description;
        if (updatedFields.sizes !== undefined) updatePayload.sizes = updatedFields.sizes;
        if (updatedFields.packagingImages !== undefined) updatePayload.packaging_images = updatedFields.packagingImages;

        await supabase.from('products').update(updatePayload).eq('id', id);
      } catch (e) {
        console.warn('Supabase update info:', e);
      }
    }

    setIsSyncing(false);
    setSyncNotice('Perubahan produk berhasil disimpan & tersinkron ke semua HP!');
    setTimeout(() => setSyncNotice(null), 3500);
  };

  const deleteProduct = async (id: string) => {
    setIsSyncing(true);
    const nextProducts = products.filter((p) => p.id !== id);
    setProducts(nextProducts);
    localStorage.setItem('bintang_has_custom_edits', 'true');
    try {
      localStorage.setItem('bintang_products', JSON.stringify(nextProducts));
    } catch (e) {
      console.warn(e);
    }

    await pushCloudStoreData({
      storeConfig,
      products: nextProducts,
      orders,
    });

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('products').delete().eq('id', id);
      } catch (e) {
        console.warn('Supabase delete info:', e);
      }
    }

    setIsSyncing(false);
    setSyncNotice('Produk berhasil dihapus dari semua perangkat!');
    setTimeout(() => setSyncNotice(null), 3500);
  };

  // Pengaturan Urutan Produk di Etalase Toko
  const reorderProducts = async (newProducts: Product[]) => {
    setProducts(newProducts);
    localStorage.setItem('bintang_has_custom_edits', 'true');
    try {
      localStorage.setItem('bintang_products', JSON.stringify(newProducts));
    } catch (e) {
      console.warn(e);
    }
    await pushCloudStoreData({
      storeConfig,
      products: newProducts,
      orders,
    });
  };

  const moveProduct = async (productId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
    const currentIndex = products.findIndex((p) => p.id === productId);
    if (currentIndex === -1) return;

    const newProducts = [...products];
    const [movedItem] = newProducts.splice(currentIndex, 1);

    if (direction === 'up') {
      const targetIndex = Math.max(0, currentIndex - 1);
      newProducts.splice(targetIndex, 0, movedItem);
    } else if (direction === 'down') {
      const targetIndex = Math.min(newProducts.length, currentIndex + 1);
      newProducts.splice(targetIndex, 0, movedItem);
    } else if (direction === 'top') {
      newProducts.unshift(movedItem);
    } else if (direction === 'bottom') {
      newProducts.push(movedItem);
    }

    await reorderProducts(newProducts);
  };

  // Ulasan Pelanggan (Cerita Pelanggan) — respons instan di UI & sinkronisasi ke penyimpanan lokal + cloud
  const addCustomerReview = async (reviewData: Omit<CustomerReview, 'id' | 'date'>): Promise<CustomerReview> => {
    const newRev: CustomerReview = {
      ...reviewData,
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
    };

    const current = storeConfigRef.current;
    const updatedReviews = [newRev, ...(current.customerReviews || [])];
    const nextConfig: StoreConfig = { ...current, customerReviews: updatedReviews };

    storeConfigRef.current = nextConfig;
    setStoreConfig(nextConfig);
    writeLocalReviewsSync(updatedReviews);
    setSyncNotice('Terima kasih! Ulasan & pesan Anda berhasil dikirim.');
    setTimeout(() => setSyncNotice(null), 3500);

    // Sinkronisasi ke cloud & Supabase di latar belakang agar tidak menahan formulir
    void persistStoreConfig(nextConfig, false);
    return newRev;
  };

  const deleteCustomerReview = async (reviewId: string) => {
    const current = storeConfigRef.current;
    const updatedReviews = (current.customerReviews || []).filter(r => r.id !== reviewId);
    const nextConfig: StoreConfig = { ...current, customerReviews: updatedReviews };

    storeConfigRef.current = nextConfig;
    setStoreConfig(nextConfig);
    writeLocalReviewsSync(updatedReviews);
    setSyncNotice('Pesan ulasan berhasil dihapus.');
    setTimeout(() => setSyncNotice(null), 3000);

    void persistStoreConfig(nextConfig, false);
  };

  // Tombol 1-Klik Sinkronisasi Manual ke Cloud
  const syncAllToCloud = async () => {
    setIsSyncing(true);
    const res = await pushCloudStoreData({
      storeConfig,
      products,
      orders,
    });
    setIsSyncing(false);

    if (res.success) {
      setSyncNotice('Berhasil! Seluruh data produk, logo & informasi toko kini tersinkron ke semua perangkat pembeli.');
    } else {
      setSyncNotice(`Info: ${res.error || 'Data tersimpan lokal'}`);
    }
    setTimeout(() => setSyncNotice(null), 4000);
  };

  // Pesanan Pelanggan (Orders)
  const updateOrderStatus = async (orderId: string, status: OrderRecord['status']) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    await updateOrderStatusInDb(orderId, status);
    setSyncNotice(`Status pesanan #${orderId} diubah menjadi "${status.toUpperCase()}".`);
    setTimeout(() => setSyncNotice(null), 3000);
  };

  const updateOrderSchedule = async (orderId: string, scheduleTime: string) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, scheduleTime } : o)));
    await updateOrderScheduleInDb(orderId, scheduleTime);
    setSyncNotice(`Jadwal pesanan #${orderId} berhasil diatur: ${scheduleTime}.`);
    setTimeout(() => setSyncNotice(null), 3000);
  };

  const deleteOrder = async (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    await deleteOrderFromDb(orderId);
    setSyncNotice(`Pesanan #${orderId} berhasil dihapus.`);
    setTimeout(() => setSyncNotice(null), 3000);
  };

  const resetToDefault = () => {
    localStorage.removeItem('bintang_products');
    localStorage.removeItem('bintang_store_config');
    localStorage.removeItem('bintang_has_custom_edits');
    localStorage.removeItem('bintang_orders');
    setProducts(INITIAL_PRODUCTS);
    setStoreConfig(DEFAULT_STORE_CONFIG);
    setOrders([]);
    setSyncNotice('Data berhasil di-reset ke setelan awal.');
    setTimeout(() => setSyncNotice(null), 3000);
  };

  const updateSupabaseCredentials = (url: string, key: string) => {
    saveSupabaseCredentials(url, key);
    reinitSupabaseClient();
    setSupabaseUrl(url);
    setSupabaseAnonKey(key);
    setSyncNotice('Koneksi Supabase berhasil diperbarui!');
    setTimeout(() => setSyncNotice(null), 3000);
  };

  return (
    <CMSContext.Provider
      value={{
        isAdminLoggedIn,
        isCMSOpen,
        isInitialLoading,
        openCMS,
        closeCMS,
        openCMSToEditProduct,
        openCMSToAddProduct,
        editingProductTarget,
        setEditingProductTarget,
        targetAddCategory,
        setTargetAddCategory,
        loginAdmin,
        logoutAdmin,
        products,
        storeConfig,
        updateStoreConfig,
        addProduct,
        updateProduct,
        deleteProduct,
        addCustomerReview,
        deleteCustomerReview,
        syncAllToCloud,
        resetToDefault,
        isSyncing,
        syncNotice,
        orders,
        refreshOrders,
        updateOrderStatus,
        updateOrderSchedule,
        deleteOrder,
        moveProduct,
        reorderProducts,
        supabaseUrl,
        supabaseAnonKey,
        updateSupabaseCredentials,
      }}
    >
      {children}
    </CMSContext.Provider>
  );
};

export const useCMS = () => {
  const context = useContext(CMSContext);
  if (!context) {
    throw new Error('useCMS must be used within a CMSProvider');
  }
  return context;
};
