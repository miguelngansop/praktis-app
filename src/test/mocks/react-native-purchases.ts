/* Mock Jest de react-native-purchases : client scriptable, aucun module natif. */
export const PURCHASES_ERROR_CODE = { PURCHASE_CANCELLED_ERROR: '1' };

export const __state = {
  configured: false,
  appUserID: '$RCAnonymousID:abc',
  info: { entitlements: { active: {} }, managementURL: null } as unknown,
  packages: [] as unknown[],
};

const listeners = new Set<(info: unknown) => void>();

const Purchases = {
  PURCHASES_ERROR_CODE,
  configure: jest.fn(({ appUserID }: { appUserID?: string }) => {
    __state.configured = true;
    if (appUserID) __state.appUserID = appUserID;
  }),
  isConfigured: jest.fn(async () => __state.configured),
  getAppUserID: jest.fn(async () => __state.appUserID),
  isAnonymous: jest.fn(async () => __state.appUserID.startsWith('$RCAnonymousID')),
  logIn: jest.fn(async (id: string) => {
    __state.appUserID = id;
    return { customerInfo: __state.info, created: false };
  }),
  logOut: jest.fn(async () => {
    __state.appUserID = '$RCAnonymousID:abc';
    return __state.info;
  }),
  addCustomerInfoUpdateListener: jest.fn((l: (info: unknown) => void) => listeners.add(l)),
  getCustomerInfo: jest.fn(async () => __state.info),
  getOfferings: jest.fn(async () => ({ current: { availablePackages: __state.packages } })),
  purchasePackage: jest.fn(async () => ({ customerInfo: __state.info, productIdentifier: 'p' })),
  restorePurchases: jest.fn(async () => __state.info),
  __emit: (info: unknown) => listeners.forEach((l) => l(info)),
};

export default Purchases;
