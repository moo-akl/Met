Source: https://developers.google.com/maps/documentation/places/web-service/session-pricing
Title: Autocomplete (New) and session pricing  |  Places API (New)  |  Google for Developers
Fetched: 2026-12-08T15:55:33.647Z

[Skip to main content](https://developers.google.com/maps/documentation/places/web-service/session-pricing#main-content)

[![Google Maps Platform](https://www.gstatic.com/images/branding/productlogos/maps_2025/v1/192px.svg)](https://developers.google.com/maps)

- [GoogleMaps Platform](https://developers.google.com/maps)

`/`

Language

- [English](https://developers.google.com/maps/documentation/places/web-service/session-pricing)
- [Deutsch](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=de)
- [Español](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=es)
- [Español – América Latina](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=es-419)
- [Français](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=fr)
- [Indonesia](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=id)
- [Italiano](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=it)
- [Polski](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=pl)
- [Português – Brasil](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=pt-br)
- [Tiếng Việt](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=vi)
- [Türkçe](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=tr)
- [Русский](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=ru)
- [עברית](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=he)
- [العربيّة](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=ar)
- [فارسی](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=fa)
- [हिंदी](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=hi)
- [বাংলা](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=bn)
- [ภาษาไทย](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=th)
- [中文 – 简体](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=zh-cn)
- [中文 – 繁體](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=zh-tw)
- [日本語](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=ja)
- [한국어](https://developers.google.com/maps/documentation/places/web-service/session-pricing?hl=ko)

[Sign in](https://developers.google.com/_d/signin?continue=https%3A%2F%2Fdevelopers.google.com%2Fmaps%2Fdocumentation%2Fplaces%2Fweb-service%2Fsession-pricing&prompt=select_account)

- [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/overview)

[Get Started](https://console.cloud.google.com/google/maps-apis/start?utm_source=Docs_GS_Button&ref=https://developers.google.com/maps/&utm_content=Docs_places_backend) [Contact sales](https://mapsplatform.google.com/contact-us/)

- On this page
- [Session billing](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-billing)
  - [Sessions terminating in a Place Details (New) Essentials request](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-a-place-details-new-essentials-request)
  - [Sessions terminating in Address Validation or Place Details (New) (non-Essentials) requests](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-address-validation-or-place-details-new-non-essentials-requests)
- [Session pricing scenarios](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-pricing-scenarios)
  - [Autocomplete for location data](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-location-data)
  - [Autocomplete for place discovery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-place-discovery)
  - [Autocomplete for checkout and delivery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-checkout-delivery)
- [Pricing without sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-without-sessions)
- [Pricing for incomplete or abandoned sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-for-incomplete-or-abandoned-sessions)

- [Home](https://developers.google.com/)
- [Products](https://developers.google.com/products)
- [Google Maps Platform](https://developers.google.com/maps)
- [Documentation](https://developers.google.com/maps/documentation)
- [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/overview)
- [Guides](https://developers.google.com/maps/documentation/places/web-service)

Was this helpful?



 Send feedback



# Autocomplete (New) and session pricing    Stay organized with collections      Save and categorize content based on your preferences.

Release Notes


- On this page
- [Session billing](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-billing)
  - [Sessions terminating in a Place Details (New) Essentials request](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-a-place-details-new-essentials-request)
  - [Sessions terminating in Address Validation or Place Details (New) (non-Essentials) requests](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-address-validation-or-place-details-new-non-essentials-requests)
- [Session pricing scenarios](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-pricing-scenarios)
  - [Autocomplete for location data](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-location-data)
  - [Autocomplete for place discovery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-place-discovery)
  - [Autocomplete for checkout and delivery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-checkout-delivery)
- [Pricing without sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-without-sessions)
- [Pricing for incomplete or abandoned sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-for-incomplete-or-abandoned-sessions)

![Spark icon](https://developers.google.com/_static/images/icons/spark.svg)

## Page Summary

outlined\_flag

- Google recommends using sessions with Autocomplete (New) to simplify pricing and provide a consistent model.

- Sessions are initiated with the first Autocomplete (New) request containing a session token and terminate with a Place Details (New) or Address Validation request using the same token.

- Three common pricing scenarios exist: Autocomplete for location data, Autocomplete for place discovery, and Autocomplete for checkout and delivery, each with its own billing structure.

- Incomplete or abandoned sessions revert to per-request pricing for Autocomplete (New) requests.

- Without sessions, each Autocomplete (New) request is billed individually.


Select platform: [Android](https://developers.google.com/maps/documentation/places/android-sdk/session-pricing "View this page for the Android platform docs.") [iOS](https://developers.google.com/maps/documentation/places/ios-sdk/session-pricing "View this page for the iOS platform docs.") [JavaScript](https://developers.google.com/maps/documentation/javascript/session-pricing "View this page for the JavaScript platform docs.") [Web Service](https://developers.google.com/maps/documentation/places/web-service/session-pricing "View this page for the Web Service platform docs.")

Google recommends that you use sessions with [Autocomplete (New)](https://developers.google.com/maps/documentation/places/web-service/place-autocomplete).
Sessions help simplify pricing and provide a consistent pricing model for use with Autocomplete (New).

A session starts with the first Autocomplete (New) request that includes a session token,
continues through each subsequent Autocomplete (New) request, and is then terminated by a request
to Place Details (New) or Address Validation that uses the session token.

After the session terminates, any call to Autocomplete (New), Place Details (New), or Address
Validation that uses the expired session token is billed as if there was no session token.

Incomplete sessions, meaning sessions that are not terminated by a request to Place Details (New)
or Address Validation, are billed only for the Autocomplete (New) requests using the
[SKU: Autocomplete Requests](https://developers.google.com/maps/billing-and-pricing/sku-details/places#places_autocomplete-request-new-ess-sku).

## Session billing

### Sessions terminating in a Place Details (New) Essentials request

For Autocomplete (New) sessions that terminate in a request using fields from
[SKU: Places API Place Details Essentials](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ess-sku):

- **First 12 Autocomplete (New) requests**: You are billed for each Autocomplete
(New) request, up to a maximum of 12 requests, using the
[SKU: Autocomplete Requests](https://developers.google.com/maps/billing-and-pricing/sku-details/places#places_autocomplete-request-new-ess-sku).

- **For Autocomplete (New) requests 13 and higher in the same session**: You are
billed at the
[SKU: Autocomplete Session Usage](https://developers.google.com/maps/billing-and-pricing/sku-details/places#autocomplete-session-new-ess-sku), meaning there is no charge for those requests.

- **Place Details (New) Essentials:** You are also billed for the terminating request at [SKU: Places API Place Details Essentials](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ess-sku).


### Sessions terminating in Address Validation or Place Details (New) (non-Essentials) requests

For Autocomplete (New) sessions that terminate in an Address Validation request or a Place
Details (New) request using fields from Place Details
[Pro](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-pro-sku),
[Enterprise](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-sku),
or [Enterprise + Atmosphere](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-plus-sku):

- **Autocomplete (New) requests:** All Autocomplete (New) requests are billed at the
[SKU: Autocomplete Session Usage](https://developers.google.com/maps/billing-and-pricing/sku-details/places#autocomplete-session-new-ess-sku),
meaning there is no charge for those requests.

- **Place Details (New) or Address Validation request:**You are also billed for the
terminating request at the appropriate SKU:
  - **Place Details (New)** terminating requests are billed at [SKU: Place Details Enterprise + Atmosphere](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-plus-sku), regardless of the fields requested.
  - **Address Validation** terminating requests are billed at [SKU: Address Validation Enterprise](https://developers.google.com/maps/billing-and-pricing/sku-details/places#address-validation-ent-sku).

## Session pricing scenarios

The three most common session pricing scenarios are:

- [Autocomplete for location data](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-location-data)
- [Autocomplete for place discovery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-place-discovery)
- [Autocomplete for checkout and delivery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-checkout-delivery)

The following sections describe the individual billing charges for each scenario.

### Autocomplete for location data

In the Autocomplete for location data scenario, you are interested in using Autocomplete (New) and
Place Details (New) to obtain location information about a place. For example, you select a
suggestion from Autocomplete (New), then use Place Details (New) to get the place's latitude and
longitude coordinates to show that place on a map.

Location information can include the following:

- Address
- Location as latitude and longitude coordinates
- Plus Code
- Types
- Viewport

This session is terminated by a single request to Place Details (New) that requests fields
defined by the
[SKU: Place Details Essentials](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ess-sku).

You are then billed as follows:

- **The first 12 Autocomplete (New) requests** are billed at the [SKU: Autocomplete Requests](https://developers.google.com/maps/billing-and-pricing/sku-details/places#places_autocomplete-request-new-ess-sku).

- **Any remaining Autocomplete (New) requests** are billed at the
[SKU: Autocomplete Session Usage](https://developers.google.com/maps/billing-and-pricing/sku-details/places#autocomplete-session-new-ess-sku),
meaning there is no charge for those requests.

- **The terminating Place Details (New) request** is charged at the
[SKU: Places API Place Details Essentials](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ess-sku).

![Billing diagram for Autocomplete for location data scenario](https://developers.google.com/static/maps/documentation/places/images/ac-location-data.svg)

### Autocomplete for place discovery

In the Autocomplete for place discovery scenario, you are interested in obtaining more than just
location data about a place. For example, you might request any of the following:

- Accessibility options
- Current opening hours
- Parking options
- Reviews
- Ratings

For this scenario, your session is terminated by a single request to Place Details (New) that
requests **any fields** included in the Place Details (New)
[Pro](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-pro-sku),
[Enterprise](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-sku), or
[Enterprise + Atmosphere](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-plus-sku) SKUs.

You are then billed as follows:

- **All Autocomplete (New) requests** are billed at the
[SKU: Autocomplete Session Usage](https://developers.google.com/maps/billing-and-pricing/sku-details/places#autocomplete-session-new-ess-sku),
meaning there is no charge for those requests.

- **The terminating Place Details (New) request** is billed at [SKU: Places API Place Details Enterprise + Atmosphere](https://developers.google.com/maps/billing-and-pricing/sku-details/places#place-details-ent-plus-sku).


![Billing diagram for Autocomplete for place discovery scenario](https://developers.google.com/static/maps/documentation/places/images/ac-place-discovery.svg)

### Autocomplete for checkout and delivery

The [Address Validation API](https://developers.google.com/maps/documentation/address-validation/overview) is a
service that accepts an address. It identifies address components and validates them. It also
standardizes the address for mailing and finds the best known latitude and longitude coordinates
for it.

In the Autocomplete for checkout and delivery scenario, you terminate the session with a request
to the
[Address Validation API](https://developers.google.com/maps/documentation/address-validation/requests-validate-address)
to validate the selected address.

You are then billed as follows:

- **All Autocomplete (New) requests** are billed at the
[SKU: Autocomplete Session Usage](https://developers.google.com/maps/billing-and-pricing/sku-details/places#autocomplete-session-new-ess-sku),
meaning there is no charge for those requests.

- **An optional Place Details Essentials request** is billed at no charge, if requested before the terminating Address Validation request.
- **The terminating Address Validation request** is billed at the
[SKU: Address Validation Enterprise](https://developers.google.com/maps/billing-and-pricing/sku-details/places#address-validation-ent-sku).


![Billing diagram for Autocomplete for checkout and delivery scenario](https://developers.google.com/static/maps/documentation/places/images/ac-checkout-delivery.svg)

## Pricing without sessions

If you don't use sessions, you are billed per request to Autocomplete (New) using the
[SKU: Autocomplete Requests](https://developers.google.com/maps/billing-and-pricing/sku-details/places#places_autocomplete-request-new-ess-sku).

## Pricing for incomplete or abandoned sessions

If a session is abandoned, meaning not terminated by a call to Place Details (New) or Address
Validation, Autocomplete (New) requests revert to the per-request pricing model and are billed
per the
[SKU: Autocomplete Requests](https://developers.google.com/maps/billing-and-pricing/sku-details/places#places_autocomplete-request-new-ess-sku).

[Previous\\
\\
arrow\_back\\
\\
Using session tokens](https://developers.google.com/maps/documentation/places/web-service/using-session-tokens)

Was this helpful?



 Send feedback



No recommendations at this time.

Try [signing in](https://developers.google.com/maps/documentation/places/web-service/session-pricing#) to your Google account.

Except as otherwise noted, the content of this page is licensed under the [Creative Commons Attribution 4.0 License](https://creativecommons.org/licenses/by/4.0/), and code samples are licensed under the [Apache 2.0 License](https://www.apache.org/licenses/LICENSE-2.0). For details, see the [Google Developers Site Policies](https://developers.google.com/site-policies). Java is a registered trademark of Oracle and/or its affiliates.

Last updated 2026-11-19 UTC.


Need to tell us more?






\[\[\["Easy to understand","easyToUnderstand","thumb-up"\],\["Solved my problem","solvedMyProblem","thumb-up"\],\["Other","otherUp","thumb-up"\]\],\[\["Missing the information I need","missingTheInformationINeed","thumb-down"\],\["Too complicated / too many steps","tooComplicatedTooManySteps","thumb-down"\],\["Out of date","outOfDate","thumb-down"\],\["Samples / code issue","samplesCodeIssue","thumb-down"\],\["Other","otherDown","thumb-down"\]\],\["Last updated 2026-11-19 UTC."\],\[\],\[\]\]



Info


Chat


API


## Page info

bug\_reportfullscreenclose\_fullscreenclose

### On this page

- On this page
- [Session billing](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-billing)
  - [Sessions terminating in a Place Details (New) Essentials request](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-a-place-details-new-essentials-request)
  - [Sessions terminating in Address Validation or Place Details (New) (non-Essentials) requests](https://developers.google.com/maps/documentation/places/web-service/session-pricing#sessions-terminating-in-address-validation-or-place-details-new-non-essentials-requests)
- [Session pricing scenarios](https://developers.google.com/maps/documentation/places/web-service/session-pricing#session-pricing-scenarios)
  - [Autocomplete for location data](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-location-data)
  - [Autocomplete for place discovery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-place-discovery)
  - [Autocomplete for checkout and delivery](https://developers.google.com/maps/documentation/places/web-service/session-pricing#ac-checkout-delivery)
- [Pricing without sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-without-sessions)
- [Pricing for incomplete or abandoned sessions](https://developers.google.com/maps/documentation/places/web-service/session-pricing#pricing-for-incomplete-or-abandoned-sessions)