# Privacy, terms, and analytics implementation

## What is implemented

- Initial Superadmin creation requires server-validated Privacy Policy and Terms acknowledgements.
- Convex stores the accepted document versions and timestamps on the created user record. Policy version: `1.0`; Terms version: `1.0`.
- Analytics preference is independent and can be accepted, declined, or left unset. Unset and declined preferences both block event recording.
- Authenticated users can review or change their preference in Settings. The server takes the user ID from the verified session, not from the request body.
- Opted-in events are first-party records in Convex. The server accepts only allowlisted event names/routes, derives broad device/browser categories from the request User-Agent, and stores an HMAC pseudonym instead of the direct user ID.
- Events do not contain passwords, auth tokens, AI prompt/response text, product details, sales, expenses, investments, or user-provided payloads.
- Duplicate event keys are ignored. Convex re-checks the user's stored consent before inserting each event.
- No external analytics vendor is configured or claimed. This implementation uses the existing Convex deployment as the event store.

## Activation

Deploy the additive Convex schema and functions before enabling the feature in a deployed environment:

```powershell
npx convex deploy
```

The app server must have its existing `CONVEX_URL` and `CINI_FIX_SERVER_SECRET` configuration. There is no analytics API key or external provider to configure. Until the updated functions are deployed, server event writes and preference changes will fail safely and the UI will report an error where appropriate.

## Before publishing the legal notices

The policy and terms are implementation drafts, not legal advice or a claim of compliance. The workspace owner must:

1. Replace the bracketed business/data-controller name and privacy/contact placeholders in the Privacy Policy and Terms.
2. Confirm Convex deployment region, subprocessors, Gemini processing, MCP hosting, and vendor terms.
3. Define a retention schedule for account, business, security, activity, and analytics data consistent with actual business/legal obligations. No automatic deletion is implemented by this feature.
4. Confirm how privacy requests and incidents will be received and handled.
5. Have the notices reviewed by qualified Philippine privacy counsel before publication.

The notice references the Philippine Data Privacy Act of 2012 (RA 10173) as the relevant framework. See the [National Privacy Commission's official Act page](https://privacy.gov.ph/data-privacy-act/).

## Event names

`page_view`, `registration_success`, `login_success`, `navigation`, and `feature_usage` are accepted by the server. The current UI emits page views, navigation, successful login, and successful initial registration. `feature_usage` is reserved for future coarse events; detailed private content must not be attached to it.
