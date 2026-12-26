interface ClientLocation {
  address: string
  latitude: number | null
  longitude: number | null
}

/**
 * Fields to rewrite when a visit is given to a different client: the visit
 * keeps its own copy of the address and map position, and a record of the
 * arrival text sent to the previous client.
 */
export function visitFieldsForNewClient(client: ClientLocation) {
  return {
    address: client.address,
    latitude: client.latitude,
    longitude: client.longitude,
    sms_sent: false,
    sms_sent_at: null,
    sms_message: null,
  }
}

/**
 * The title follows the client only while it is still the suggested one;
 * a title the user wrote is left alone.
 */
export function titleForNewClient(
  title: string,
  previousSuggestion: string | null,
  nextSuggestion: string,
): string {
  const current = title.trim()
  return !current || current === previousSuggestion ? nextSuggestion : title
}
