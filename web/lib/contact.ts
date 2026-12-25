import type { Catalogue } from "./api";

/** The contact page only exists when there is a way to reach the shop. */
export const hasContact = ({ info, settings }: Catalogue) =>
  !!(info.phone || info.email || settings.whatsapp_number);
