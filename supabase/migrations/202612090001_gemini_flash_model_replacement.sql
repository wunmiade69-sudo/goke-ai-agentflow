-- Move existing Google agents away from the legacy Gemini 2.5 Flash model ID.
-- Safe to re-run: agents already using the replacement are not changed.
update public.agents
set model_name = 'gemini-3.5-flash-lite',
    updated_at = now()
where model_provider = 'google'
  and model_name = 'gemini-2.5-flash';
