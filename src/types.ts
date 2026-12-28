export type VehicleType = 'Sedan' | 'SUV' | 'Hatchback' | 'Auto';

export type DriverStatus = 'pending' | 'approved' | 'suspended';

export type TripStatus =
  | 'searching'
  | 'accepted'
  | 'arrived'
  | 'started'
  | 'completed'
  | 'cancelled';

export type PanelTab = 'dispatch' | 'trips' | 'drivers';

export type DispatchMode = 'broadcast' | 'direct';

export interface Driver {
  /** Firestore document ID (10-digit mobile string) */
  id: string;
  name: string;
  mobile: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  status: DriverStatus;
  activationCode: string;
  isActivated: boolean;
  isOnline: boolean;
  lat: number;
  lng: number;
  approxLocation: string;
  /** Epoch ms parsed from Firestore Timestamp */
  lastLocationUpdate: number | null;
}

export interface Trip {
  /** Auto-generated Firestore document ID */
  id: string;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropAddress: string;
  approxLocation: string;
  vehicleType: VehicleType;
  fare: number;
  tariffConfig?: Record<string, unknown>;
  vendorCommissionAmount?: number;
  driverBalanceAmount?: number;
  vendorCommissionPaid?: boolean;
  driverBalancePaid?: boolean;
  settlementStatus?: 'PENDING' | 'PARTIAL' | 'SETTLED';
  status: TripStatus;
  assignedDriverMobile: string;
  assignedDriverName: string;
  rejectedBy: string[];
  /** Epoch ms parsed from Firestore Timestamp */
  createdAt: number | null;
}

export interface BookingInput {
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropAddress: string;
  approxLocation: string;
  vehicleType: VehicleType;
  fare: string | number;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}
