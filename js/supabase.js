import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://dxlvlillxhwqkpsacpxh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yCOS0neEJicvl1kzCfkS7Q__n764_7t";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
