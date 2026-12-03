/** Shapes returned by the database functions (snake_case, as stored). */
export interface Perms { edit: boolean; sell: boolean; fund: boolean; invite: boolean }

export interface SnapMember {
  user_id: string;
  role: 'owner' | 'member';
  bed_uid: string | null;
  auto_pay: boolean;
  perms: Perms;
  joined_at: string;
  username: string;
  display_name: string;
  appearance: unknown;
  character_id: string;
  online: boolean;
  last_seen: string | null;
  focus_state: 'idle' | 'focus' | 'break' | null;
  activity: string | null;
}

export interface SnapItem {
  uid: string;
  item_id: string;
  owner_id: string | null;
  house_id: string | null;
  scope: 'personal' | 'house';
  fixture_of: string | null;
  color: string | null;
  price_paid: number;
  paid_from: 'personal' | 'fund' | 'template' | 'import';
  acquired_at: string;
}

export interface SnapPlacement { uid: string; house_id: string; floor: number; pos: number[]; q: number; parent: string | null }

export interface SnapShare { user_id: string; amount: number; paid_at: string | null; paid_from: string | null }
export interface SnapBill { id: string; amount: number; due_at: string; issued_at: string; status: 'unpaid' | 'paid'; mode: string; shares: SnapShare[] }

export interface SnapHouse {
  id: string;
  owner_id: string;
  level: number;
  next_due_at: string;
  layout_version: number;
  rent_mode: 'equal' | 'percent' | 'fixed';
  rent_split: Record<string, number>;
  fund_coins: number;
  require_approval: boolean;
}

export interface HouseTx { id: string; house_id: string; user_id: string | null; kind: string; amount: number; balance_after: number; note: string; created_at: string }
export interface HistoryRow { id: number; user_id: string | null; item_uid: string | null; item_id: string | null; action: string; detail: unknown; created_at: string }

export interface Profile { user_id: string; username: string; display_name: string; appearance: unknown; character_id: string; local_import_at: string | null }

export interface Snapshot {
  server_now: string;
  me: string;
  house: SnapHouse;
  members: SnapMember[];
  items: SnapItem[];
  placements: SnapPlacement[];
  bills: SnapBill[];
  fund_log: HouseTx[];
  history: HistoryRow[];
  wallet: { coins: number; gems: number };
  clothing: string[];
  profile: Profile;
  template: { level: number; rent: number; capacity: number };
}

export interface Friend {
  user_id: string; username: string; display_name: string; appearance: unknown;
  online: boolean; focus_state: string; in_shared_home: boolean; same_house: boolean; last_seen: string | null;
}

export interface Card { user_id: string; username: string; display_name: string; appearance?: unknown }

export interface FriendRequest { id: string; from_user: string; to_user: string; status: string; created_at: string }
export interface Invitation {
  id: string; house_id: string; inviter_id: string; invitee_id: string | null; code: string | null;
  expires_at: string; status: 'pending' | 'accepted' | 'rejected' | 'expired' | 'cancelled'; created_at: string;
}
export interface JoinRequest { id: string; house_id: string; user_id: string; invitation_id: string | null; status: string; created_at: string }
export interface ChatMsg { id: number; house_id: string; user_id: string; body: string; created_at: string }
export interface StatusRow { user_id: string; last_seen: string | null; focus_state: string | null; activity: string | null; house_id: string | null }
export interface ServerTx { id: string; kind: string; currency: 'coins' | 'gems'; amount: number; balance_after: number; ref_id: string; note: string; created_at: string }
