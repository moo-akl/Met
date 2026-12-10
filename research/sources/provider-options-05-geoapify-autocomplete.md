Source: https://www.geoapify.com/address-autocomplete
Title: Address Autocomplete API: Search As You Type | Geoapify
Fetched: 2026-12-08T15:54:29.869Z

![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='587'%20width='857'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)

![](<Base64-Image-Removed>)![Address autocomplete form example](https://www.geoapify.com/static/7d60b62b47ede23824cdb85d87669e2d/46748/address-autocomplete-example-3.png)

# Address Autocomplete API

Address suggestions with coordinates while users type

We built our Address Autocomplete API for use in address autocomplete inputs. For example, for validating addresses in HTML forms. When users enter free-form addresses, the API returns matching, standardized addresses with coordinates and a confidence score.

The API returns address suggestions as you type. So, if you type _"Munic"_, the API will return _"Munich, Germany"_ and more address suggestions to choose from.

Use our API to autofill addresses at the **street**, **city**, **postcode**, and other address levels. You can also set biases and filters to make your search even more accurate.

[Get started](https://www.geoapify.com/get-started-with-maps-api/)

[Documentation](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/)

On this page

- [About Autocomplete API](https://www.geoapify.com/address-autocomplete/#about)
- [Live demo](https://www.geoapify.com/address-autocomplete/#demo)
- [Parameters](https://www.geoapify.com/address-autocomplete/#parameters)
- [Use Cases](https://www.geoapify.com/address-autocomplete/#use-cases)
- [Features and capabilities](https://www.geoapify.com/address-autocomplete/#features)
- [Getting started](https://www.geoapify.com/address-autocomplete/#getting-started)
- [NPM libraries](https://www.geoapify.com/address-autocomplete/#npm-libraries)
- [Pricing](https://www.geoapify.com/address-autocomplete/#pricing)
- [Guides](https://www.geoapify.com/address-autocomplete/#guides)
- [Tutorials](https://www.geoapify.com/address-autocomplete/#tutorials)
- [FAQ](https://www.geoapify.com/address-autocomplete/#faq)

## Try Our Address Autocomplete API

Enter an address here to try location autocomplete for yourself:

API documentation and Playground for Geoapify Location Platform

[MapLibre](https://maplibre.org/) \| Powered by [Geoapify](https://www.geoapify.com/) \| [© OpenMapTiles](https://openmaptiles.org/) [© OpenStreetMap](https://www.openstreetmap.org/copyright) contributors

We use the [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete) library for this demo.
Try more API options with the [Address Autocomplete Playground >>](https://apidocs.geoapify.com/playground/geocoding/#autocomplete)

## Autocomplete Address API: Request and Parameters

Send the text the user has typed so far to `GET https://api.geoapify.com/v1/geocode/autocomplete` and get up to `limit` suggestions back. For example, "350 5th Ave" with a bias towards Midtown Manhattan:

```javascript
https://api.geoapify.com/v1/geocode/autocomplete?text=350%205th%20Ave&bias=proximity:-73.9857,40.7484&format=json&apiKey=YOUR_API_KEY
```

The first suggestion (response shortened):

```json
{
  "results": [\
    {\
      "formatted": "350 5th Avenue, New York, NY 10118, United States of America",\
      "address_line1": "350 5th Avenue",\
      "address_line2": "New York, NY 10118, United States of America",\
      "lat": 40.748883,\
      "lon": -73.98603,\
      "result_type": "building",\
      "rank": {\
        "confidence": 1,\
        "match_type": "full_match"\
      }\
    }\
  ]
}
```

| Parameter | Description |
| --- | --- |
| `text` | Required. The address or part of it, as typed (1–1024 characters, URL-encoded). |
| `type` | Limits results to one level: `country`, `state`, `city`, `postcode`, `street`, `amenity` or `locality` (administrative areas, including postcodes, districts, cities, counties and states). |
| `lang` | Result language as an ISO 639-1 code, for example `lang=de`. |
| `filter` | Keeps only results inside an area: `countrycode:`, `circle:`, `rect:` or `place:`. |
| `bias` | Ranks results near a location or area first without removing others: `proximity:`, `circle:`, `rect:` or `countrycode:`. |
| `limit` | Number of suggestions, from 1 to 100. Default: 5. |
| `format` | `geojson` (default), `json` or `xml`. |

A filter removes results outside the area; a bias only changes their order. See the [Address Autocomplete API documentation](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) for all options, or try them in the [Playground](https://apidocs.geoapify.com/playground/geocoding/#autocomplete).

Autocomplete is the type-ahead counterpart of the Geocoding search API: use it while the user types, and the [Geocoding API](https://www.geoapify.com/geocoding-api/) for a complete address.

## Address Autocomplete API Use Cases

### Autofill a City or Postcode on your Website

Say you want your users to be able to search for results near a location, for example:

- Choose a city to show hotels nearby
- Enter a postcode to show the closest shops or transportation stops

You can use the Address Autocomplete API with type parameters (such as type=city or type=postcode) to let your users autofill a location.

Check our [NPM Libraries](https://www.npmjs.com/~geoapify) that will help you add Address Autofill to your website or app.

Here's an example of a bounding box and coordinates that can be used to show results on a map and allow users to search for what they need:

- ▶


datasource:{}4 keys
- old\_name:"Lutèce"
- country:"France"
- country\_code:"fr"
- region:"Metropolitan France"
- state:"Ile-de-France"
- city:"Paris"
- lon:2.3483915
- lat:48.8534951
- formatted:"Paris, Ile-de-France, France"
- address\_line1:"Paris"
- address\_line2:"Ile-de-France, France"
- category:"administrative"
- ▶


timezone:{}7 keys
- result\_type:"city"
- ▶


rank:{}5 keys
- place\_id:"5194a2957b81c9024059ece5d2533f6d4840f00101f9016517010000000000c00208"
- ▶


bbox:{}4 keys
  - lon1:2.224122
  - lat1:48.8155755
  - lon2:2.4697602
  - lat2:48.902156

We also return a _place\_id_ that you can use to retrieve the city polygon with the [Place Details API](https://www.geoapify.com/place-details-api/).

### Autofill a Location to Show on a Map

You have a map and you want to use address autocomplete input to zoom the map to the selected location. In this case it’s not important to find the exact house or building. The goal is to show surroundings.

This is useful for:

- Showing places nearby
- Analyzing the location
- Choosing route waypoints and visualizing the route
- Choosing a location for isoline

You can add Address Autocomplete with our [NPM Libraries](https://www.npmjs.com/~geoapify), or you can develop your own control using Address Autocomplete API. Check out this [JSFiddle demo](https://jsfiddle.net/Geoapify/jsgw53z8/) for an example.

Using Leaflet map? No problem. We've created a [Leaflet map plugin](https://geoapify.github.io/leaflet-address-search-plugin/) that lets you add Address Autocomplete input with a few lines of code.

### Autofill Postal Addresses

If you need to collect a customer’s postal address, for example to ship some goods, our Location Autocomplete API can help. This task is a bit different from choosing cities or locations. In this case you need to collect the exact address and exact location.

The problem you might run into here is that there is no geo database, either open or proprietary (such as Google Maps) that includes all existing addresses. And new buildings and roads are being added all the time.

Our API can help you even if a place is not mapped up to the building level, but only the street level. It assumes the house number is correct even if it can't check it, and shows you confidence level coefficients to help you assess the results.

So you need to allow adding addresses even if they are not suggested by address autocomplete. What do you do? Well, we've added in [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete) possibility to show in the dropdown list non verified streets and house numbers (the `allowNonVerifiedHouseNumber` and `allowNonVerifiedStreet` options). The non-verified part of the address is shown in red:

![Missing house visualization example](https://www.geoapify.com/static/c2933ab7036acdd26e0ecccf66690edc/fcda8/missing-house-number-example.png)

The API also shows you the appropriate confidence level coefficients:

```json
{
  "confidence":0.3535714285714286,
  "confidence_city_level":1,
  "confidence_street_level":0.7071428571428572,
  "match_type":"match_by_street"
}
```

Another option is to ask your customer to show you their exact location on a map. Check out [this JSFiddle](https://jsfiddle.net/Geoapify/g9xhcye0/) for a demonstration of how to do that.

### Address Collection Forms

You can also collect postal addresses by asking users to fill an address form. You can ask them to add in the country, city, postcode, street and house number in separate inputs.

With address autofill forms, you need to keep in mind that some addresses might not be in databases. It's important to allow adding non-verified house numbers and streets.

Here is a JSFiddle that demonstrates how to create an address collection form:

Collect customer's payment address on website and verify it - JSFiddle

Collect customer's payment address on website and verify it

```javascript
// The API Key provided is restricted to JSFiddle website
// Get your own API Key on https://myprojects.geoapify.com
const myAPIKey = "6dc7fb95a3b246cfa0f3bcef5ce9ed9a";

const streetInput = new autocomplete.GeocoderAutocomplete(
  document.getElementById("street"),
  myAPIKey, {
  	type: "street",
    allowNonVerifiedHouseNumber: true,
    allowNonVerifiedStreet: true,
    skipDetails: true,
    skipIcons: true,
    placeholder: " "
  });

const stateInput = new autocomplete.GeocoderAutocomplete(
  document.getElementById("state"),
  myAPIKey, {
    type: "state",
    skipDetails: true,
    placeholder: " ",
    skipIcons: true
  });

const cityInput = new autocomplete.GeocoderAutocomplete(
  document.getElementById("city"),
  myAPIKey, {
    type: "city",
    skipDetails: true,
    skipIcons: true,
    placeholder: " "
  });

const countryInput = new autocomplete.GeocoderAutocomplete(
  document.getElementById("country"),
  myAPIKey, {
    type: "country",
    skipDetails: true,
    placeholder: " ",
    skipIcons: true
  });

const postcodeElement = document.getElementById("postcode");
const housenumberElement = document.getElementById("housenumber");

streetInput.on('select', (street) => {
  if (street) {
    streetInput.setValue(street.properties.street || '');
  }

  if (street && street.properties.housenumber) {
    housenumberElement.value = street.properties.housenumber;
  }

  if (street && street.properties.postcode) {
    postcodeElement.value = street.properties.postcode;
  }

  if (street && street.properties.city) {
    cityInput.setValue(street.properties.city);
  }

  if (street && street.properties.state) {
    stateInput.setValue(street.properties.state);
  }

  if (street && street.properties.country) {
    countryInput.setValue(street.properties.country);
  }
});

cityInput.on('select', (city) => {

  if (city) {
    cityInput.setValue(city.properties.city || '');
  }

  if (city && city.properties.postcode) {
    postcodeElement.value = city.properties.postcode;
  }

  if (city && city.properties.state) {
    stateInput.setValue(city.properties.state);
  }

  if (city && city.properties.country) {
    countryInput.setValue(city.properties.country);
  }
});

stateInput.on('select', (state) => {

  if (state) {
    stateInput.setValue(state.properties.state || '');
  }

  if (state && state.properties.country) {
    countryInput.setValue(state.properties.country);
  }
});

function checkAddress() {
  const postcode = document.getElementById("postcode").value;;
  const city = cityInput.getValue();
  const street = streetInput.getValue();
  const state = stateInput.getValue();
  const country = countryInput.getValue();
  const housenumber = document.getElementById("housenumber").value;

  const message = document.getElementById("message");
  message.textContent = "";

  if (!postcode || !city || !street || !housenumber || !state || !country) {
    highlightEmpty();
    message.textContent = "Please fill in the required fields and check your address again.";
    return;
  }

  // Check the address with Geoapify Geocoding API
  // You may use it for internal information only. Please note that house numbers might be missing for new buildings and non-mapped buildings. So consider that most addresses with verified streets and cities are correct.
  fetch(`https://api.geoapify.com/v1/geocode/search?housenumber=${encodeURIComponent(housenumber)}&street=${encodeURIComponent(street)}&postcode=${encodeURIComponent(postcode)}&city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}&country=${encodeURIComponent(country)}&apiKey=${myAPIKey}`).then(result => result.json()).then((result) => {
    let features = result.features || [];

    // To find a confidence level that works for you, try experimenting with different levels
    const confidenceLevelToAccept = 0.25;
    features = features.filter(feature => feature.properties.rank.confidence >= confidenceLevelToAccept);

    if (features.length) {
      const foundAddress = features[0];
      if (foundAddress.properties.rank.confidence === 1) {
        message.textContent = `We verified the address you entered. The formatted address is: ${foundAddress.properties.formatted}`;
      } else if (foundAddress.properties.rank.confidence > 0.5 && foundAddress.properties.rank.confidence_street_level === 1) {
        message.textContent = `We have some doubts about the accuracy of the address: ${foundAddress.properties.formatted}`
      } else if (foundAddress.properties.rank.confidence_street_level === 1) {
        message.textContent = `We can confirm the address up to street level: ${foundAddress.properties.formatted}`
      } else {
        message.textContent = `We can only verify your address partially. The address we found is ${foundAddress.properties.formatted}`
      }
    } else {
      message.textContent = "We cannot find your address. Please check if you provided the correct address."
    }
  });
}

function highlightEmpty() {
  const toHightlight = [];

  if (!document.getElementById("postcode").value) {
    toHightlight.push(document.getElementById("postcode"));
  }

  if (!cityInput.getValue()) {
    toHightlight.push(cityInput.inputElement);
  }

  if (!streetInput.getValue()) {
    toHightlight.push(streetInput.inputElement);
  }

  if (!document.getElementById("housenumber").value) {
    toHightlight.push(document.getElementById("housenumber"));
  }

  if (!stateInput.getValue()) {
    toHightlight.push(stateInput.inputElement);
  }

  if (!countryInput.getValue()) {
    toHightlight.push(countryInput.inputElement);
  }

  toHightlight.forEach(element => element.classList.add("warning-input"));

  setTimeout(() => {
    toHightlight.forEach(element => element.classList.remove("warning-input"));
  }, 3000);
}
```

```html
<div class="address-collection-container">
  <div class="address-row">
    <div class="address-field-with-label main-part  margin-right">
      <label for="street">Street:</label><br>
      <div id="street" class="address-field autocomplete-container"></div>
    </div>

    <div class="address-field-with-label">
      <label for="housenumber">House number:</label><br>
      <input id="housenumber" class="geoapify-autocomplete-input small-input"/>
    </div>
  </div>

  <div class="address-row">
    <div class="address-field-with-label main-part">
      <label for="address-additional">Apartment, suite (optional):</label><br>
      <input id="address-additional" class="geoapify-autocomplete-input"/>
    </div>
  </div>

  <div class="address-row">

    <div class="address-field-with-label main-part  margin-right">
      <label for="city">City:</label><br>
      <div id="city" class="address-field autocomplete-container"></div>
    </div>

    <div class="address-field-with-label">
      <label for="postcode">ZIP code:</label><br>
      <input id="postcode" class="geoapify-autocomplete-input small-input"/>
    </div>
  </div>

  <div class="address-row">
    <div class="address-field-with-label main-part  margin-right">
      <label for="state">State:</label><br>
      <div id="state" class="address-field autocomplete-container"></div>
    </div>

    <div class="address-field-with-label main-part">
      <label for="country">Country:</label><br>
      <div id="country" class="address-field autocomplete-container"></div>
    </div>
  </div>

  <div id="message" class="message-container"></div>
  <div class="button-container"><button onclick="checkAddress()">Check address</button></div>
</div>
```

Here is [another Address Form example](https://jsfiddle.net/Geoapify/stgek5wf/) that shows how to add a pre-defined country filter and set language.

## Features and capabilities

Explore the full range of features and capabilities offered by the service:

### Address Autofill, formatted addresses, and coordinates from any address input

Our Address Autofill API returns well-formatted addresses, including separate address components like house number, street, postcode (or zipcode), city, state, country and latitude/longitude coordinates.

Here's an example of an Autocomplete API URL for the _"Gabelsbergerstr 14, Regensburg"_ address string:

```javascript
https://api.geoapify.com/v1/geocode/autocomplete?text=Gabelsbergerstr%2014%2C%20Regensburg&format=json&apiKey=YOUR_API_KEY
```

Please note that the address should be URL-encoded as part of the URL.

The Address Suggestion API returns all the locations corresponding to the address in the original query including parsed address, formatted addresses, and components:

- ▶


results:\[\]3 items
  - ▶


    0:{}23 keys
    - ▶


      datasource:{}4 keys
    - country:"Germany"
    - country\_code:"de"
    - state:"Bavaria"
    - city:"Regensburg"
    - postcode:"93047"
    - street:"Gabelsbergerstraße"
    - housenumber:"14"
    - iso3166\_2:"DE-BY"
    - lon:12.1065634
    - lat:49.0157478
    - state\_code:"BY"
    - result\_type:"building"
    - formatted:"Gabelsbergerstraße 14, 93047 Regensburg, Germany"
    - address\_line1:"Gabelsbergerstraße 14"
    - address\_line2:"93047 Regensburg, Germany"
    - category:"amenity.toilet"
    - ▶


      timezone:{}7 keys
    - plus\_code:"8FXJ2484+7J"
    - plus\_code\_short:"84+7J Regensburg, Bavaria, Germany"
    - ▶


      rank:{}6 keys
    - place\_id:"51b1e65b7a8f36284059f2fd1e0604824840f00103f9012de511fb02000000c00203"
    - ▶


      bbox:{}4 keys
  - ▶


    1:{}24 keys
  - ▶


    2:{}24 keys
- ▶


query:{}2 keys
  - text:"Gabelsbergerstr 14, Regensburg"
  - ▶


    parsed:{}4 keys

The result object also contains place ids. You can pass the ids to [Place Details API](https://www.geoapify.com/place-details-api/) to get building geometries, contact details, website, and other information.

### Autofill Postcodes (or zip codes) and Other Address Levels

Our API accepts location type as a parameter, so you can create inputs for postcode, city, country, and more. Here’s an example of a postcode autocomplete URL, searching postcodes in Germany that start with _"8033"_:

```javascript
https://api.geoapify.com/v1/geocode/autocomplete?text=8033&type=postcode&filter=countrycode:de&format=json&limit=20&apiKey=YOUR_API_KEY
```

The default number of returned results is 5; set `limit` up to 100 to get more.

This API request returns the 6 Munich postcodes starting with _"8033"_:

- ▶


results:\[\]6 items
  - ▶


    0:{}24 keys
    - country:"Germany"
    - country\_code:"de"
    - state:"Bavaria"
    - city:"Munich"
    - postcode:"80331"
    - suburb:"Old Town"
    - ▶


      other\_names:{}10 keys
    - ▶


      datasource:{}4 keys
    - state\_code:"BY"
    - iso3166\_2:"DE-BY"
    - result\_type:"postcode"
    - lon:11.573098431
    - lat:48.135914603
    - parent\_as\_place\_id:true
    - formatted:"Old Town, 80331 Munich, Germany"
    - address\_line1:"Old Town"
    - address\_line2:"80331 Munich, Germany"
    - category:"administrative"
    - ▶


      timezone:{}7 keys
    - plus\_code:"8FWH4HPF+96"
    - plus\_code\_short:"PF+96 Munich, Bavaria, Germany"
    - ▶


      rank:{}3 keys
    - place\_id:"515d1155286d25274059887753a665114840f00101f90147dc000000000000c0020792030f38303333312b64652b706172656e74"
    - ▶


      bbox:{}4 keys
  - ▶


    1:{}23 keys
  - ▶


    2:{}24 keys
  - ▶


    3:{}24 keys
  - ▶


    4:{}24 keys
  - ▶


    5:{}24 keys
- ▶


query:{}2 keys
  - text:"8033"
  - ▶


    parsed:{}2 keys

The type parameter accepts _"country"_, _"state"_, _"city"_, _"postcode"_, _"street"_, _"amenity"_ and _"locality"_ (administrative areas, including postcodes, districts, cities, counties and states). Visit [the docs page](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) to learn more.

### Easy to Use and Integrate

The Address Autocomplete API works via HTTP GET requests, so it’s cross-platform and you can integrate it into any website or app. The API returns a JSON object which map libraries can easily visualize. Works with MapLibre GL, Leaflet, OpenLayers, and others.

Each address suggestion contains a formatted address for both the complete address and address parts. These can be used to set a visual focus for the primary and secondary address parts:

[![Highlight the primary and secondary parts for addresses](https://www.geoapify.com/static/b84fee0df1439a87d0e1127fa70f5648/0a47e/address-autocomplete-london-2.png)](https://www.geoapify.com/static/b84fee0df1439a87d0e1127fa70f5648/63a68/address-autocomplete-london-2.png)

Highlight the primary and secondary parts for addresses

### Ready-to-use NPM Libraries

With @geoapify libraries, you can add an address autocomplete field to your website in just a few minutes:

- [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete)
- [@geoapify/react-geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/react-geocoder-autocomplete)
- [@geoapify/angular-geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/angular-geocoder-autocomplete)
- [@geoapify/leaflet-address-search-plugin](https://www.npmjs.com/package/@geoapify/leaflet-address-search-plugin)
- Vue: use the JavaScript package in a component ( [example below](https://www.geoapify.com/address-autocomplete/#npm-libraries))

Our libraries are open source, so you can use them in their current form, or as an example when developing your own implementations.

### Multilanguage Support

Address Autocomplete API supports multiple languages, so you can show your customers address suggestions in their own language.

Here’s a URL example of Address Autocomplete API with language parameter:

```jsx
https://api.geoapify.com/v1/geocode/autocomplete?text=Berlin%20central&limit=5&lang=de&apiKey=YOUR_API_KEY
```

You can get the user language settings, for example, from the browser language preferences:

```javascript
const language = window.navigator.userLanguage || window.navigator.language;
```

### Use Biases and Filters to Search Nearby

Autocomplete API allows you to set preferred locations by view box, within a radius, or within a country. Use it to “search nearby”, “search within the visible area”, or limit your search to a specific area. Try the filters and biases for yourself in our [Address Autocomplete Playground](https://apidocs.geoapify.com/playground/geocoding/#autocomplete).

### Place Details with Place Details API

Autocomplete API returns a place ID that you can use with our [Place Details API](https://www.geoapify.com/place-details-api/) to get detailed information about the place, the building geometry, or boundaries. For example, here are the boundaries of the City of London:

![Get Place Details for the "City Of London" address suggestion](https://www.geoapify.com/static/09939b6e9c5d711fa87b66b10d44854d/c0388/boundaries-city-of-london.png)

Get Place Details for the "City Of London" address suggestion

If you're specifically interested in working with administrative or custom boundaries, take a look at our dedicated [Boundaries API](https://www.geoapify.com/boundaries-api/).

### Affordable and Permissive

We built the Geoapify Address Autocomplete API on open-data sources. That means you get permissive conditions - you can store and cache your address results and suggestions - and [affordable prices](https://www.geoapify.com/pricing/).

Our **Free Tier** includes up to **3000 address autocomplete requests per day** (~ 90000 requests/month).

[Start now](https://www.geoapify.com/get-started-with-maps-api/)

[Playground](https://apidocs.geoapify.com/playground/geocoding/#autocomplete)

[DOCUMENTATION](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/)

[Pricing](https://www.geoapify.com/pricing/)

## Getting started

Getting started with the Address Autocomplete API is easy:

### 1\. Register and Get an API Key

You'll need an API Key to use the API. To get one:

- register on [MyProject Geoapify](https://myprojects.geoapify.com/) page
- create a new project
- switch to the "API keys" page and get an API key

### 2\. Add an Address Input Field with Autocomplete Function

Our Address Autocomplete API returns address suggestions for the address provided. But you also want to have it work when a user types an address input. As they type, address suggestions come up.

Check out this [Tutorial](https://www.geoapify.com/tutorial/address-input-for-address-validation-and-address-verification-forms-tutorial/) that shows you how to implement the address autofill input from scratch.

However, you don't always have to do it from scratch. We've created [NPM libraries](https://www.geoapify.com/address-autocomplete/#npm-libraries) that will help you add the address input to your website just by adding a few lines of code.

You can use these packages with or without a map library (Maplibre GL, Leaflet, OpenLayers). You can also customize the look and feel of the components with provided styles or with custom CSS.

## NPM Packages for Address Autofill Functionality

![JavaScript Address Autocomplete library](https://www.geoapify.com/static/62b9be543d4ceca80b41c8a718ce5e38/577dc/js.png)

#### [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete)

The Vanilla JS npm-package transforms a given element (for example, div) into an address autocomplete field. The library also offers several CSS styling options, including light and dark schemes.

This package doesn't have dependencies, so you can rest assured there won't be any dependency-related problems when you update the libraries.

Here's how to add the address autocomplete:

```html
<div id="autocomplete" class="autocomplete-container"></div>
```

```js
import { GeocoderAutocomplete } from '@geoapify/geocoder-autocomplete';

const autocomplete = new GeocoderAutocomplete(document.getElementById("autocomplete"),
  'YOUR_API_KEY', { /* Geocoder options */ });

autocomplete.on('select', (location) => {
    // check selected location here
});
```

![Angular Address Autocomplete library](https://www.geoapify.com/static/412fc9676cf8ba6cbbbf0a96aee67e7e/577dc/angular.png)

#### [@geoapify/angular-geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/angular-geocoder-autocomplete)

Angular wrapper for _@geoapify/geocoder-autocomplete_. Provides an angular component, with inputs and outputs for Address Autocomplete parameters.

Here's how you can add the address autocomplete:

**angular.json:**

```json
"styles": [\
    ...\
    "node_modules/@geoapify/geocoder-autocomplete/styles/round-borders.css",\
    "src/styles.scss"\
]
```

**Importing the module:**

```js
import { BrowserModule } from '@angular/platform-browser';
import { NgModule } from '@angular/core';
import { AppComponent } from './app.component';
import { GeoapifyGeocoderAutocompleteModule } from '@geoapify/angular-geocoder-autocomplete';

@NgModule({
  declarations: [\
    AppComponent\
  ],
  imports: [\
    BrowserModule,\
    GeoapifyGeocoderAutocompleteModule.withConfig('YOUR_API_KEY')\
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }
```

**Using the component:**

```html
<geoapify-geocoder-autocomplete (placeSelect)="placeSelected($event)" />
```

![ReactJS Address Autocomplete library](https://www.geoapify.com/static/d6a404d5cb99fe1f34bda0d017fd5b36/577dc/react.png)

#### [@geoapify/react-geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/react-geocoder-autocomplete)

React wrapper for @geoapify/geocoder-autocomplete. The library provides a react component with fields corresponding to Address Autocomplete API parameters and events.

Here's how you can add the address autocomplete:

```js
import React, { useState } from 'react'
import { GeoapifyGeocoderAutocomplete, GeoapifyContext } from '@geoapify/react-geocoder-autocomplete'
import '@geoapify/geocoder-autocomplete/styles/minimal.css'

const App = () => {
  ...

  function onPlaceSelect(value) {
    console.log(value);
  }

  function onSuggestionChange(value) {
    console.log(value);
  }

  return <GeoapifyContext apiKey="YOUR_API_KEY_HERE">
    <GeoapifyGeocoderAutocomplete
      placeSelect={onPlaceSelect}
      suggestionsChange={onSuggestionChange}
    />
  </GeoapifyContext>
}

export default App
```

#### Vue 3: use the JavaScript package in a component

There is no separate Vue package: the dependency-free [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete) works inside a Vue component. Create it when the component is mounted and call `destroy()` before it is removed:

```html
<template>
  <div ref="host" class="autocomplete-container"></div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { GeocoderAutocomplete } from '@geoapify/geocoder-autocomplete';
import '@geoapify/geocoder-autocomplete/styles/minimal.css';

const emit = defineEmits(['select']);
const host = ref(null);
let autocomplete;

onMounted(() => {
  autocomplete = new GeocoderAutocomplete(host.value, 'YOUR_API_KEY', {
    placeholder: 'Enter an address',
    limit: 5
  });
  autocomplete.on('select', (feature) => emit('select', feature));
});

onBeforeUnmount(() => autocomplete?.destroy());
</script>

<style>
.autocomplete-container { position: relative; }
</style>
```

#### [@geoapify/leaflet-address-search-plugin](https://www.npmjs.com/package/@geoapify/leaflet-address-search-plugin)

Plugin for the address input for Leaflet map library. Here’s an example of how to add the addresses support for Leaflet to your code:

```js
const addressSearchControl = L.control.addressSearch(myAPIKey, {
  position: 'topleft',
  resultCallback: (address) => {
    console.log(address)
  },
  suggestionsCallback: (suggestions) => {
    console.log(suggestions);
  }
});

map.addControl(addressSearchControl);
```

[Here](https://geoapify.github.io/leaflet-address-search-plugin/index.html) you can find a demo of using Geoapify Autocomplete as a Leaflet plugin.

## How Much Does It Cost?

We've kept our pricing fair and straightforward. 1 API request = 1 credit. That means that if you send an API request when your customer types a letter into a form, that counts as 1 credit.

Our generous free pricing plan includes up to 3000 credits per day. Need more? Check out our [pricing plans](https://www.geoapify.com/pricing/), or get in touch and we'll help you figure out the best plan for your needs.

You can keep the cost lower with these tips, too:

- Send your API request only when your user stops typing. This helps you skip unnecessary requests. You can play with the “debounceDelay” parameter if you use one of our NPM libraries.
- Skip sending requests for few letters/few numbers addresses as it's very unlikely that you will get valuable results for this address string.
- Use country filters to restrict address search to only within a certain country.

## Guides

These guides show how to add address autocomplete to an app and keep suggestions in the right place, with ready-to-run examples.

01

### Add autocomplete to your app

Add an address field with suggestions, or collect several addresses as route stops.

- [Add address autocomplete to an app](https://apidocs.geoapify.com/how-to/addresses/add-address-autocomplete/)
Beginner10 min

- [Collect and reorder route waypoints in a web app](https://apidocs.geoapify.com/how-to/routing/collect-route-waypoints/)
Beginner8 min


02

### Return the address the user means

Limit suggestions to the countries you serve.

- [Restrict address search to a country](https://apidocs.geoapify.com/how-to/addresses/restrict-address-search-country/)
Beginner7 min


## Tutorials for Fast and Reliable Address Autocomplete

Explore step-by-step tutorials on using the Location Autocomplete API — from basic integration to advanced usage and user experience optimization:

[![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='322'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![Address autofill form example](https://www.geoapify.com/static/b4f02a4eac2913f7cf3d4a6ca791ff0c/3c8b4/address-autofill-form-example-4.png)\\
\\
**How to make Address Autofill forms**\\
\\
Learn how to create address autofill forms to collect payment and shipping addresses. See JSFiddle code samples to start quickly.](https://www.geoapify.com/tutorial/address-autofill-form/) [![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='309'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![JSFiddle Tutorial for address input form](https://www.geoapify.com/static/9d052802bf70a45422c283d101865c52/e2376/address-input-for-address-forms-tutorial.png)\\
\\
**How to create an Address Input with Autocomplete**\\
\\
This tutorial illustrates creating an address input with autocomplete functionality for address validation/address verification forms.](https://www.geoapify.com/tutorial/address-input-for-address-validation-and-address-verification-forms-tutorial/) [![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='300'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![Learn how to create a Leaflet map widget with an address autocomplete input for your WordPress website with this step-by-step tutorial.](https://www.geoapify.com/static/a317c15f831fc1b04278be6f8b7a34fc/c89fc/leaflet-map-with-address-autocomplete.png)\\
\\
**How to add a Leaflet map with an address autocomplete to your WordPress website**\\
\\
Learn how to create a Leaflet map widget with an address autocomplete input for your WordPress website with this step-by-step tutorial](https://www.geoapify.com/tutorial/add-map-with-address-autocomplete-to-wordpress/) [![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='424'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![Address suggestions from the dropdown list](https://www.geoapify.com/static/140de68b3ee33eff3efe72da93beb2df/f9ea0/autocomplete.png)\\
\\
**Address autocomplete npm packages for JavaScript, Angular and ReactJS**\\
\\
We've created Address Autocomplete npm packages for you. Choose Vanilla JS, Angular, or React components for your website or app.](https://www.geoapify.com/address-autocomplete-component-npm-package/) [![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='300'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![Address autocomplete input showing address and place suggestions in a single dropdown](https://www.geoapify.com/static/e9b79851f07b9946b67a6fc85b988553/c89fc/place-search-in-address-autocomplete.png)\\
\\
**Address Autocomplete with Built-In Places Support**\\
\\
@geoapify/geocoder-autocomplete now uses both the Geoapify Address Autocomplete API and Places API to suggest addresses, businesses, and POIs in a single input](https://www.geoapify.com/address-autocomplete-with-built-in-places-support/) [![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='305.6027164685908'%20width='600'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)\\
\\
![](<Base64-Image-Removed>)![Location autocomplete field](https://www.geoapify.com/static/59f3ca82a8f9a00672720b4a644d182b/995c3/location-autocomplete.png)\\
\\
**Location autocomplete with Angular**\\
\\
Geoapify provides an API which allows searching a location by the query string. In this article, we provide you an example of how](https://www.geoapify.com/location-autocomplete-with-angular/)

## FAQ

### How is the Address Autocomplete API different than Geocoding API?

The Autocomplete API returns address suggestions for a provided address string. The [Geocoding API](https://www.geoapify.com/geocoding-api/) searches the corresponding location for a given address. The Address Autocomplete API also works with partial addresses and tries to guess the address the user is looking for. The Geocoding API assumes that the full address was already provided. See our [JavaScript geocoding tutorial](https://www.geoapify.com/tutorial/how-to-implement-geocoding-javascript-tutorial/) for a practical forward geocoding example.

### How can I get started using the Address Autocomplete API?

Address Autocomplete API helps you create address inputs and address verification forms. Call the API when a user inputs information, and show address suggestions in a dropdown or another list. Check out our step by step [tutorial](https://www.geoapify.com/tutorial/address-input-for-address-validation-and-address-verification-forms-tutorial/) on creating an address autocomplete input with HTML, CSS, and JavaScript.

### How much does Address Autocomplete API cost?

Our flexible packages are priced depending on your usage. Our free tier gives you up to 3000 requests per day, so you can start at zero cost and extend according to your needs. One Address Autocomplete API request counts as one credit. Check out [Geoapify Pricing](https://www.geoapify.com/pricing/) for more details.

### Can I really use Address Autocomplete for Free?

Yes. You can use the Free plan at no cost for commercial projects, including in production, within the plan's usage and feature limits. You must provide the required Geoapify and data-source attribution. See the [commercial-use FAQ](https://www.geoapify.com/pricing/#commercial-use) and [attribution requirements](https://www.geoapify.com/terms-and-conditions/#attribution) for details.

### What happens if my website has a surge in visits and I accidentally go over limits?

Our plans have soft limits, so we won't ban you from further queries if you go over the usage limits. However, we do apply rate limits for users who significantly exceed the limits, to protect our other customers. If you exceed the limits regularly we suggest a plan upgrade. Our team is on hand to help you find the best one for you.

### How often do you release new versions of the npm-packages?

We release new versions when needed for bug fixes and to improve functionality. The libraries are open source, so you are welcome to create a pull request on GitHub.

### How can I add autocomplete to my address field on my WordPress website?

You can easily add the Address Autocomplete API to any CMS website including WordPress, Joomla, WooCommerce, and others. For example, you can integrate [@geoapify/geocoder-autocomplete](https://www.npmjs.com/package/@geoapify/geocoder-autocomplete) library. Try out this [tutorial](https://www.geoapify.com/tutorial/add-map-with-address-autocomplete-to-wordpress/) that demonstrates how to do that.

### Can I use the Location Autocomplete API for place names or POIs?

Yes, Geoapify’s Location Autocomplete API can return not only address suggestions but also places of interest, city names, and other location-based results, depending on your use case and parameters.

### What is the difference between Address Autocomplete and Address Autofill APIs?

There’s no real difference — both terms refer to the same Geoapify API that returns address suggestions as the user types. "Address Autocomplete" highlights the interactive suggestion process, while "Address Autofill" refers to completing the address once a suggestion is selected.

### What is the best address autocomplete API?

It depends on your addresses and your app. Compare APIs on: house-number coverage in the countries you serve, filters and biases to keep suggestions local, response time while typing, the result types you need (addresses, postcodes, places), the price per request, whether you may store the results, and ready-made components. Geoapify Address Autocomplete is built on open data such as OpenStreetMap, costs 1 credit per request with 3,000 free credits a day, and lets you store results with attribution. Try your own addresses in the [Playground](https://apidocs.geoapify.com/playground/geocoding/#autocomplete) and see [Pricing](https://www.geoapify.com/pricing/).

### Can I use address autocomplete in a Vue application?

Yes. There is no separate Vue package, but the dependency-free `@geoapify/geocoder-autocomplete` library works inside a Vue component: create it in `onMounted` and call `destroy()` in `onBeforeUnmount`. See the [Vue 3 example](https://www.geoapify.com/address-autocomplete/#npm-libraries) above.

### How many suggestions does the Autocomplete API return?

5 by default. Set the `limit` parameter to get from 1 to 100 suggestions. Each request costs 1 credit, however many suggestions it returns. See the [documentation](https://apidocs.geoapify.com/docs/geocoding/address-autocomplete/) for all parameters.

![](data:image/svg+xml;charset=utf-8,%3Csvg%20height='566'%20width='1780'%20xmlns='http://www.w3.org/2000/svg'%20version='1.1'%3E%3C/svg%3E)

![](<Base64-Image-Removed>)![World map](https://www.geoapify.com/static/c7d058aa00eadd246d0b2f4950b1a2bb/17c83/bg-banner-map.png)

## Ready To Get Started?

Get an [API Key](https://www.geoapify.com/get-started-with-maps-api/) and try Geoapify Address Autocomplete API today.

Or if you need help getting started, [get in touch](mailto:info@geoapify.com). Our team is here to support you.

We use cookies to improve website functionality and ensure optimal performance. Some features, like our live chat widget, rely on cookies to operate correctly. If you would like to contact us via Live Chat, please allow statistical cookies.

[Cookie policy](https://www.geoapify.com/cookie-policy)

Manage my cookiesAccept all