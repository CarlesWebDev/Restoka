import type {
  AgentLog,
  DailySaleRecord,
  Ingredient,
  MenuItem,
  Proposal,
  PurchaseOrder,
  Supplier,
} from "@/lib/mock-store";

export interface PresetData {
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  dailySales: DailySaleRecord[];
  suppliers: Supplier[];
  proposals: Proposal[];
  purchaseOrders: PurchaseOrder[];
  agentLogs: AgentLog[];
}

export function createEmptyPreset(): PresetData {
  return {
    ingredients: [],
    menuItems: [],
    dailySales: [],
    suppliers: [],
    proposals: [],
    purchaseOrders: [],
    agentLogs: [],
  };
}

export {
  CAFE_AGENT_LOGS,
  CAFE_INGREDIENTS,
  CAFE_MENU_ITEMS,
  CAFE_PROPOSALS,
  CAFE_PURCHASE_ORDERS,
  CAFE_SUPPLIERS,
  createCafePreset,
} from "./cafe-preset";

export {
  GROCERY_AGENT_LOGS,
  GROCERY_INGREDIENTS,
  GROCERY_MENU_ITEMS,
  GROCERY_PROPOSALS,
  GROCERY_PURCHASE_ORDERS,
  GROCERY_SUPPLIERS,
  createGroceryPreset,
} from "./grocery-preset";

export {
  MOCK_AVAILABLE_SPREADSHEETS,
  MOCK_GMAIL_ALERT,
  createInitialGoogleState,
} from "./google-integration";
