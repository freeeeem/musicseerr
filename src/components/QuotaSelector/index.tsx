import defineMessages from '@app/utils/defineMessages';
import React, { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.QuotaSelector', {
  musicRequests:
    '{quotaLimit} <quotaUnits>{items} per {quotaDays} {days}</quotaUnits>',
  items: '{count, plural, one {item} other {items}}',
  days: '{count, plural, one {day} other {days}}',
  unlimited: 'Unlimited',
});

interface QuotaSelectorProps {
  mediaType: 'artist' | 'album' | 'music';
  defaultDays?: number;
  defaultLimit?: number;
  dayOverride?: number;
  limitOverride?: number;
  dayFieldName: string;
  limitFieldName: string;
  isDisabled?: boolean;
  onChange: (fieldName: string, value: number) => void;
}

const QuotaSelector = ({
  mediaType,
  dayFieldName,
  limitFieldName,
  defaultDays = 7,
  defaultLimit = 0,
  dayOverride,
  limitOverride,
  isDisabled = false,
  onChange,
}: QuotaSelectorProps) => {
  const initialDays = defaultDays ?? 7;
  const initialLimit = defaultLimit ?? 0;
  const [quotaDays, setQuotaDays] = useState(initialDays);
  const [quotaLimit, setQuotaLimit] = useState(initialLimit);
  const intl = useIntl();

  useEffect(() => {
    onChange(dayFieldName, quotaDays);
  }, [dayFieldName, onChange, quotaDays]);

  useEffect(() => {
    onChange(limitFieldName, quotaLimit);
  }, [limitFieldName, onChange, quotaLimit]);

  return (
    <div className={`${isDisabled ? 'opacity-50' : ''}`}>
      {intl.formatMessage(messages.musicRequests, {
        quotaLimit: (
          <select
            id={limitFieldName}
            className="short inline"
            value={limitOverride ?? quotaLimit}
            onChange={(e) => setQuotaLimit(Number(e.target.value))}
            disabled={isDisabled}
          >
            <option value="0">{intl.formatMessage(messages.unlimited)}</option>
            {[...Array(100)].map((_item, i) => (
              <option value={i + 1} key={`${mediaType}-limit-${i + 1}`}>
                {i + 1}
              </option>
            ))}
          </select>
        ),
        quotaDays: (
          <select
            id={dayFieldName}
            className="short inline"
            value={dayOverride ?? quotaDays}
            onChange={(e) => setQuotaDays(Number(e.target.value))}
            disabled={isDisabled}
          >
            <option value="0">{intl.formatMessage(messages.unlimited)}</option>
            {[...Array(100)].map((_item, i) => (
              <option value={i + 1} key={`${mediaType}-days-${i + 1}`}>
                {i + 1}
              </option>
            ))}
          </select>
        ),
        items: intl.formatMessage(messages.items, { count: quotaLimit }),
        days: intl.formatMessage(messages.days, { count: quotaDays }),
        quotaUnits: function quotaUnits(msg) {
          return (
            <span className={limitOverride || quotaLimit ? '' : 'hidden'}>
              {msg}
            </span>
          );
        },
      })}
    </div>
  );
};

export default React.memo(QuotaSelector);
