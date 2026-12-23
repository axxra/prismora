import { html } from 'lit';

/** What a visitor can use, or read, before the script has arrived. */
export const view = () => html`
  <form id="form">
    <pm-input id="email" name="email" label="Email"></pm-input>
    <pm-input id="city" name="city" label="City" value="Paris"></pm-input>
    <pm-checkbox id="terms" name="terms">Terms</pm-checkbox>
    <pm-checkbox id="letter" name="letter" checked>Newsletter</pm-checkbox>
    <pm-checkbox id="fixed" name="fixed" readonly>Not yours to tick</pm-checkbox>
    <pm-switch id="news" name="news">News</pm-switch>
    <pm-number-input id="quantity" name="quantity" label="Quantity" value="1"></pm-number-input>
    <pm-slider id="volume" name="volume" label="Volume" value="20"></pm-slider>
    <pm-range-slider id="price" name="price" label="Price" value="20,40" step="10"></pm-range-slider>
    <pm-date-picker id="day" name="day" label="Day"></pm-date-picker>
    <pm-date-picker id="stay" name="stay" label="Stay" range value="2026-12-24/2026-12-27"></pm-date-picker>
    <pm-time-picker id="time" name="time" label="Time"></pm-time-picker>
    <pm-phone-input id="phone" name="phone" label="Phone"></pm-phone-input>
    <pm-pin-input id="code" name="code" label="Code" length="4"></pm-pin-input>
    <pm-color-picker id="colour" name="colour" label="Colour"></pm-color-picker>
  </form>
  <pm-filter-bar id="search" label="Search"></pm-filter-bar>
  <pm-composer id="message" label="Message"></pm-composer>
  <pm-compare id="compare" value="50"></pm-compare>
  <pm-accordion><pm-accordion-item id="more" heading="More">Text</pm-accordion-item><pm-accordion-item id="less" heading="Less" open>Text</pm-accordion-item></pm-accordion>
  <pm-notification-center id="bell" notifications='[{"id":"1","title":"Build finished"}]'></pm-notification-center>
  <pm-avatar id="face" name="Ada Lovelace" src="/missing.png"></pm-avatar>
  <pm-image id="photo" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" alt="A drawing" loading="eager"></pm-image>
  <pm-image id="lost" src="/missing.png" alt="A lost photo" loading="eager"></pm-image>
  <pm-dialog id="dialog" heading="Delete the project?">This cannot be undone.<pm-button slot="footer" variant="outline">Cancel</pm-button><pm-button slot="footer" tone="danger">Delete</pm-button></pm-dialog>
  <pm-calendar id="calendar" label="Date"></pm-calendar>
  <pm-scheduler id="scheduler" label="Team" addable></pm-scheduler>
  <img src="/slow.png" alt="">
`;
