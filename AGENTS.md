Crop lifecycle helpers stay in `src/lib/crop-lifecycle.ts` so crop cards and Finance selections share the same date/status rules.
Behavior tests live in the top-level `tests/` folder and use Bun's built-in test runner to stay outside the Vite app bundle.
Shared Edge Function input guards live in `supabase/functions/_shared` so handlers and behavior tests enforce the same allowlists; farm reports read through the caller-authenticated client so row-level rules remain effective.
Crop expense categories and activity presets live in `src/lib/crop-expense-taxonomy.ts` so Finance and crop expense entry stay aligned.
Security-definer membership and role helpers disclose only caller-authorized information, preventing enumeration of other users' access.
Inventory movement triggers verify farm access to the referenced item before changing stock, preventing cross-farm mutations.
Sales and purchase payment statuses are guarded by a database trigger so client requests cannot assert settlement.
Crop programme template reads are creator-scoped by database policies to prevent cross-user exposure.
Farm user creation stays in the `manage-users` Edge Function, which validates farm-owner authority and enrolls each account before reporting success, so browser requests cannot assign users to arbitrary farms.