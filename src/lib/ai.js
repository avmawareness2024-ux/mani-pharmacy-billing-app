import { supabase } from './supabaseClient.js';

export async function lookupComposition(productName) {
  const { data, error } = await supabase.functions.invoke('lookup-composition', {
    body: { productName },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.composition || '';
}
