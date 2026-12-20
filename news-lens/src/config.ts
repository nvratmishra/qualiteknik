// Public settings. Nothing here is secret: the publishable key only reaches what row level security allows,
// and the push key is the public half of the pair (the private half lives on the server).
export const SUPABASE_URL = "https://qrhbryfxtqgmqnyqwqnj.supabase.co";
export const SUPABASE_KEY = "sb_publishable_gTPKsqcmk8bE8TxziuYpsQ_QYkibl1F";
export const VAPID_PUBLIC_KEY = "BFKgjk5vq_qf2Cu_cluqpoTqSYIcILA51uaTXB9W0sbekGzTF7mn9AFupvnML9otNJSbVWwlkbOFaUwTAcUdIhk";

export const SITE = "https://www.qualiteknik.site";
export const APP_URL = `${SITE}/lens`;

// Sign-in with Google or Apple shows only once each is switched on in Supabase (Authentication > Providers).
export const OAUTH_PROVIDERS: ("google" | "apple")[] = [];
