/** Which events and places a visitor sees. The rules live in lib/contexts/catalogue/domain/visibility.ts. */
export {
  ageDays, eventDays, eventTime, hasAge, isExpired, isFree, isOpenOnDay, parseFilters, publishedItem, similarUpcoming, visibleItems,
  type Context, type VisibleItem,
} from './contexts/catalogue/domain/visibility';
