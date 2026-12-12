# Kyven Cloud · Preview owner guide

Open the live preview in a separate tab. Go to **/setup** and use the private one-time invite supplied separately. Use a new email address not already registered on the preview, a unique test password of 12+ characters and an authenticator app. Never share the invitation, password, QR image or authenticator codes. This invite is for a temporary development environment only and expires after 24 hours or first use.

After enrollment, wait for the **next** six-digit code before signing in. Choose **Edit website** in your account, or open **/admin/website**. Public sign-up at /register is for customers only.

## Where to make changes

- **Brand & SEO:** logo upload, brand name, two accent colors, announcement and displayed coupon, title, meta description and footer message. Coupon text is promotional copy, not a checkout discount.
- **Header options:** support label and destination, client area label, theme button, currency picker and starting currency. Support points to FAQ until you supply a support destination.
- **Menus & sidebar:** both desktop menus and the mobile drawer share the same groups, links and subtitles. Use an HTTPS address, `mailto:` address, internal path, or a section anchor. Anchors include `#features`, `#services`, `#steps`, `#about`, `#faq` and `#service-minecraft`. If you change a service slug, replace links containing the old slug. Remove links to hidden sections manually.
- **Hero content / Moving cards / Statistics:** edit the intro, benefits and button, upload new card images, change captions and border colors, switch motion off, and edit the fact strip. The moving cards are a visual showcase, not a list of products available for order. Keep at least three cards. Reference artwork is for design review; replace it with licensed assets before commercial use.
- **Hosting services:** edit public service descriptions, names, images, groups, visibility and monthly price labels. Enter a separate amount per currency or leave blank to omit. This is not a checkout or currency exchange engine. Use unique lowercase slugs with hyphens. The catalog needs at least one service record, which can be unpublished.
- **Catalog labels:** adjust the service finder and detail dialog wording.
- **Page sections:** open a row to change its visibility, copy and items. Use **items** for FAQs (title = question, body = answer), reviews and location descriptions. The locations and reviews sections start hidden. Add a section and select a type. The arrows and drag handles change order; the copy and trash icons duplicate or remove a row. Repeated section types should not be targeted by a shared anchor.
- **Footer links:** edit the bottom menu.

## Publishing

Choose **Save draft** to refresh the private preview. The monitor and phone controls change the preview size. Save before navigating away. Uploaded media is immediately public to anyone who knows its URL; never upload personal documents or payment proofs. Accepts JPEG, PNG or WebP up to 4 MB and 16 megapixels. Changes to the website itself are not live until **Publish** is confirmed.

To revert, select **Version history**, restore a previous publication into the draft, review it and publish again. Resetting the draft to live discards pending edits. If another staff member saved changes first, reload to get the newer version. Reload an already open public tab after publishing.

The preview does not accept orders or payments. Data cannot be guaranteed across sandbox resets. No production server, database, or API credentials should be used here.

**Custom pages:** edit the pages linked from Minecraft, Games, Services and Company under **Custom pages**. The URL is `/p/` followed by the page slug. Choose a title, description, body, optional image, button and SEO title. Turn on Published and publish the site to make the page accessible, then use its path in Menus & sidebar or Footer links. The draft iframe previews the homepage, not draft-only page links. Pre-launch notices are informational, not offers to sell unsupported services. Replace draft legal notices before accepting customers.
