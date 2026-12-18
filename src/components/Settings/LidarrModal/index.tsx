import Modal from '@app/components/Common/Modal';
import SensitiveInput from '@app/components/Common/SensitiveInput';
import type { LidarrTestResponse } from '@app/components/Settings/SettingsServices';
import useToasts from '@app/hooks/useToasts';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { isValidURL } from '@app/utils/urlValidationHelper';
import { Transition } from '@headlessui/react';
import type { LidarrSettings } from '@server/lib/settings';
import axios from 'axios';
import { Field, Formik } from 'formik';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import Select from 'react-select';
import * as Yup from 'yup';

type OptionType = {
  value: number;
  label: string;
};

const messages = defineMessages('components.Settings.LidarrModal', {
  createlidarr: 'Add New Lidarr Server',
  create4klidarr: 'Add New 4K Lidarr Server',
  editlidarr: 'Edit Lidarr Server',
  edit4klidarr: 'Edit 4K Lidarr Server',
  validationNameRequired: 'You must provide a server name',
  validationHostnameRequired: 'You must provide a valid hostname or IP address',
  validationPortRequired: 'You must provide a valid port number',
  validationApiKeyRequired: 'You must provide an API key',
  validationRootFolderRequired: 'You must select a root folder',
  validationProfileRequired: 'You must select a quality profile',
  toastLidarrTestSuccess: 'Lidarr connection established successfully!',
  toastLidarrTestFailure: 'Failed to connect to Lidarr.',
  add: 'Add Server',
  defaultserver: 'Default Server',
  default4kserver: 'Default 4K Server',
  servername: 'Server Name',
  hostname: 'Hostname or IP Address',
  port: 'Port',
  ssl: 'Use SSL',
  apiKey: 'API Key',
  baseUrl: 'URL Base',
  syncEnabled: 'Enable Scan',
  externalUrl: 'External URL',
  qualityprofile: 'Quality Profile',
  metadataprofile: 'Metadata Profile',
  rootfolder: 'Root Folder',
  server4k: '4K Server',
  server4kHelp:
    'Only if you have a separate 4K instance. Leave unchecked for a single server.',
  selectQualityProfile: 'Select quality profile',
  selectMetadataProfile: 'Select metadata profile',
  selectRootFolder: 'Select root folder',
  loadingprofiles: 'Loading quality profiles…',
  testFirstQualityProfiles: 'Test connection to load quality profiles',
  loadingmetadataprofiles: 'Loading metadata profiles…',
  testFirstMetadataProfiles: 'Test connection to load metadata profiles',
  loadingrootfolders: 'Loading root folders…',
  testFirstRootFolders: 'Test connection to load root folders',
  loadingTags: 'Loading tags…',
  testFirstTags: 'Test connection to load tags',
  tags: 'Tags',
  enableSearch: 'Enable Automatic Search',
  tagRequests: 'Tag Requests',
  tagRequestsInfo:
    "Automatically add an additional tag with the requester's user ID & display name",
  monitorNewItems: 'Monitor New Items',
  monitorAll: 'All',
  monitorNone: 'None',
  monitorNew: 'New Only',
  validationApplicationUrl: 'You must provide a valid URL',
  validationApplicationUrlTrailingSlash: 'URL must not end in a trailing slash',
  validationBaseUrlLeadingSlash: 'URL base must have a leading slash',
  validationBaseUrlTrailingSlash: 'URL base must not end in a trailing slash',
  notagoptions: 'No tags.',
  selecttags: 'Select tags',
  apiKeyHelp: 'Find it in Lidarr: Settings > General > Security > API Key',
  baseUrlHelp:
    'If you set a URL Base in Lidarr (Settings > General > Host), enter it here (e.g. /lidarr). Leave blank otherwise.',
  externalUrlHelp:
    'For clickable links on media pages when the hostname is not reachable from outside your network.',
  syncEnabledHelp:
    'Scan Lidarr for existing media and request status so users cannot request content already available.',
  enableSearchHelp:
    'Automatically trigger a search in Lidarr when a request is approved.',
});

interface LidarrModalProps {
  lidarr: LidarrSettings | null;
  onClose: () => void;
  onSave: () => void;
}

const LidarrModal = ({ onClose, lidarr, onSave }: LidarrModalProps) => {
  const intl = useIntl();
  const initialLoad = useRef(!lidarr);
  const { addToast } = useToasts();
  const [isValidated, setIsValidated] = useState(lidarr ? true : false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResponse, setTestResponse] = useState<LidarrTestResponse>({
    profiles: [],
    metadataProfiles: [],
    rootFolders: [],
    tags: [],
  });

  const LidarrSettingsSchema = Yup.object().shape({
    name: Yup.string().required(
      intl.formatMessage(messages.validationNameRequired)
    ),
    hostname: Yup.string().required(
      intl.formatMessage(messages.validationHostnameRequired)
    ),
    port: Yup.number()
      .nullable()
      .required(intl.formatMessage(messages.validationPortRequired)),
    apiKey: Yup.string().required(
      intl.formatMessage(messages.validationApiKeyRequired)
    ),
    rootFolder: Yup.string().required(
      intl.formatMessage(messages.validationRootFolderRequired)
    ),
    activeProfileId: Yup.string().required(
      intl.formatMessage(messages.validationProfileRequired)
    ),
    externalUrl: Yup.string()
      .test(
        'valid-url',
        intl.formatMessage(messages.validationApplicationUrl),
        isValidURL
      )
      .test(
        'no-trailing-slash',
        intl.formatMessage(messages.validationApplicationUrlTrailingSlash),
        (value) => !value || !value.endsWith('/')
      ),
    baseUrl: Yup.string()
      .test(
        'leading-slash',
        intl.formatMessage(messages.validationBaseUrlLeadingSlash),
        (value) => !value || value.startsWith('/')
      )
      .test(
        'no-trailing-slash',
        intl.formatMessage(messages.validationBaseUrlTrailingSlash),
        (value) => !value || !value.endsWith('/')
      ),
  });

  const testConnection = useCallback(
    async ({
      hostname,
      port,
      apiKey,
      baseUrl,
      useSsl = false,
    }: {
      hostname: string;
      port: number;
      apiKey: string;
      baseUrl?: string;
      useSsl?: boolean;
    }): Promise<LidarrTestResponse | null> => {
      setIsTesting(true);
      try {
        const response = await axios.post<LidarrTestResponse>(
          '/api/v1/settings/lidarr/test',
          {
            hostname,
            apiKey,
            port: Number(port),
            baseUrl,
            useSsl,
          }
        );

        setIsValidated(true);
        setTestResponse(response.data);
        if (initialLoad.current) {
          addToast(intl.formatMessage(messages.toastLidarrTestSuccess), {
            appearance: 'success',
            autoDismiss: true,
          });
        }
        return response.data;
      } catch (err) {
        setIsValidated(false);
        if (initialLoad.current) {
          const detail = axios.isAxiosError(err)
            ? err.response?.data?.message
            : undefined;
          addToast(
            detail
              ? `${intl.formatMessage(messages.toastLidarrTestFailure)} (${detail})`
              : intl.formatMessage(messages.toastLidarrTestFailure),
            {
              appearance: 'error',
              autoDismiss: true,
            }
          );
        }
        return null;
      } finally {
        setIsTesting(false);
        initialLoad.current = true;
      }
    },
    [addToast, intl]
  );

  useEffect(() => {
    if (lidarr) {
      testConnection({
        apiKey: lidarr.apiKey,
        hostname: lidarr.hostname,
        port: lidarr.port,
        baseUrl: lidarr.baseUrl,
        useSsl: lidarr.useSsl,
      });
    }
  }, [lidarr, testConnection]);

  return (
    <Transition
      as="div"
      appear
      show
      enter="transition-opacity ease-in-out duration-300"
      enterFrom="opacity-0"
      enterTo="opacity-100"
      leave="transition-opacity ease-in-out duration-300"
      leaveFrom="opacity-100"
      leaveTo="opacity-0"
    >
      <Formik
        initialValues={{
          name: lidarr?.name,
          hostname: lidarr?.hostname,
          port: lidarr?.port ?? 8686,
          ssl: lidarr?.useSsl ?? false,
          apiKey: lidarr?.apiKey,
          baseUrl: lidarr?.baseUrl,
          activeProfileId: lidarr?.activeProfileId,
          activeMetadataProfileId: lidarr?.activeMetadataProfileId,
          rootFolder: lidarr?.activeDirectory,
          tags: lidarr?.tags ?? [],
          isDefault: lidarr?.isDefault ?? false,
          is4k: lidarr?.is4k ?? false,
          externalUrl: lidarr?.externalUrl,
          syncEnabled: lidarr?.syncEnabled ?? false,
          enableSearch: !lidarr?.preventSearch,
          tagRequests: lidarr?.tagRequests ?? false,
          monitorNewItems: lidarr?.monitorNewItems ?? 'all',
        }}
        validationSchema={LidarrSettingsSchema}
        onSubmit={async (values) => {
          try {
            const profileName = testResponse.profiles.find(
              (profile) => profile.id === Number(values.activeProfileId)
            )?.name;
            const metadataProfileName = testResponse.metadataProfiles?.find(
              (profile) => profile.id === Number(values.activeMetadataProfileId)
            )?.name;

            const submission = {
              name: values.name,
              hostname: values.hostname,
              port: Number(values.port),
              apiKey: values.apiKey,
              useSsl: values.ssl,
              baseUrl: values.baseUrl,
              activeProfileId: Number(values.activeProfileId),
              activeProfileName: profileName,
              activeMetadataProfileId: Number(values.activeMetadataProfileId),
              activeMetadataProfileName: metadataProfileName,
              activeDirectory: values.rootFolder,
              is4k: values.is4k,
              tags: values.tags,
              isDefault: values.isDefault,
              externalUrl: values.externalUrl,
              syncEnabled: values.syncEnabled,
              preventSearch: !values.enableSearch,
              tagRequests: values.tagRequests,
              monitorNewItems: values.monitorNewItems,
            };
            if (!lidarr) {
              await axios.post('/api/v1/settings/lidarr', submission);
            } else {
              await axios.put(
                `/api/v1/settings/lidarr/${lidarr.id}`,
                submission
              );
            }

            onSave();
          } catch {
            // set error here
          }
        }}
      >
        {({
          errors,
          touched,
          values,
          handleSubmit,
          setFieldValue,
          isSubmitting,
          isValid,
        }) => {
          return (
            <Modal
              onCancel={onClose}
              okButtonType="primary"
              okText={
                isSubmitting
                  ? intl.formatMessage(globalMessages.saving)
                  : lidarr
                    ? intl.formatMessage(globalMessages.save)
                    : intl.formatMessage(messages.add)
              }
              secondaryButtonType="warning"
              secondaryText={
                isTesting
                  ? intl.formatMessage(globalMessages.testing)
                  : intl.formatMessage(globalMessages.test)
              }
              onSecondary={async () => {
                if (values.apiKey && values.hostname && values.port) {
                  const data = await testConnection({
                    apiKey: values.apiKey,
                    baseUrl: values.baseUrl,
                    hostname: values.hostname,
                    port: values.port,
                    useSsl: values.ssl,
                  });
                  if (data) {
                    if (
                      (!values.baseUrl || values.baseUrl === '/') &&
                      data.urlBase
                    ) {
                      setFieldValue('baseUrl', data.urlBase);
                    }
                    if (!values.activeProfileId && data.profiles.length > 0) {
                      setFieldValue('activeProfileId', data.profiles[0].id);
                    }
                    if (
                      !values.activeMetadataProfileId &&
                      (data.metadataProfiles ?? []).length > 0
                    ) {
                      setFieldValue(
                        'activeMetadataProfileId',
                        data.metadataProfiles![0].id
                      );
                    }
                    if (!values.rootFolder && data.rootFolders.length > 0) {
                      setFieldValue('rootFolder', data.rootFolders[0].path);
                    }
                  }
                }
              }}
              secondaryDisabled={
                !values.apiKey ||
                !values.hostname ||
                !values.port ||
                isTesting ||
                isSubmitting
              }
              okDisabled={!isValidated || isSubmitting || isTesting || !isValid}
              onOk={() => handleSubmit()}
              title={
                !lidarr
                  ? intl.formatMessage(
                      values.is4k
                        ? messages.create4klidarr
                        : messages.createlidarr
                    )
                  : intl.formatMessage(
                      values.is4k ? messages.edit4klidarr : messages.editlidarr
                    )
              }
            >
              <div className="mb-6">
                <div className="form-row">
                  <label htmlFor="isDefault" className="checkbox-label">
                    {intl.formatMessage(
                      values.is4k
                        ? messages.default4kserver
                        : messages.defaultserver
                    )}
                  </label>
                  <div className="form-input-area">
                    <Field type="checkbox" id="isDefault" name="isDefault" />
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="is4k" className="checkbox-label">
                    {intl.formatMessage(messages.server4k)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.server4kHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <Field type="checkbox" id="is4k" name="is4k" />
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="name" className="text-label">
                    {intl.formatMessage(messages.servername)}
                    <span className="label-required">*</span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        id="name"
                        name="name"
                        type="text"
                        autoComplete="off"
                        data-form-type="other"
                        data-1pignore="true"
                        data-lpignore="true"
                        data-bwignore="true"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('name', e.target.value);
                        }}
                      />
                    </div>
                    {errors.name &&
                      touched.name &&
                      typeof errors.name === 'string' && (
                        <div className="error">{errors.name}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="hostname" className="text-label">
                    {intl.formatMessage(messages.hostname)}
                    <span className="label-required">*</span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <span className="protocol">
                        {values.ssl ? 'https://' : 'http://'}
                      </span>
                      <Field
                        id="hostname"
                        name="hostname"
                        type="text"
                        inputMode="url"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('hostname', e.target.value);
                        }}
                        className="rounded-r-only"
                      />
                    </div>
                    {errors.hostname &&
                      touched.hostname &&
                      typeof errors.hostname === 'string' && (
                        <div className="error">{errors.hostname}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="port" className="text-label">
                    {intl.formatMessage(messages.port)}
                    <span className="label-required">*</span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        id="port"
                        name="port"
                        type="text"
                        inputMode="numeric"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('port', e.target.value);
                        }}
                      />
                    </div>
                    {errors.port &&
                      touched.port &&
                      typeof errors.port === 'string' && (
                        <div className="error">{errors.port}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="ssl" className="checkbox-label">
                    {intl.formatMessage(messages.ssl)}
                  </label>
                  <div className="form-input-area">
                    <Field
                      type="checkbox"
                      id="ssl"
                      name="ssl"
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setIsValidated(false);
                        setFieldValue('ssl', e.target.checked);
                      }}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="apiKey" className="text-label">
                    {intl.formatMessage(messages.apiKey)}
                    <span className="label-required">*</span>
                    <span className="label-tip">
                      {intl.formatMessage(messages.apiKeyHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <SensitiveInput
                        as="field"
                        id="apiKey"
                        name="apiKey"
                        type="text"
                        autoComplete="off"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('apiKey', e.target.value);
                        }}
                      />
                    </div>
                    {errors.apiKey &&
                      touched.apiKey &&
                      typeof errors.apiKey === 'string' && (
                        <div className="error">{errors.apiKey}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="baseUrl" className="text-label">
                    {intl.formatMessage(messages.baseUrl)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.baseUrlHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        id="baseUrl"
                        name="baseUrl"
                        type="text"
                        autoComplete="off"
                        data-form-type="other"
                        data-1pignore="true"
                        data-lpignore="true"
                        data-bwignore="true"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('baseUrl', e.target.value);
                        }}
                      />
                    </div>
                    {errors.baseUrl &&
                      touched.baseUrl &&
                      typeof errors.baseUrl === 'string' && (
                        <div className="error">{errors.baseUrl}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="externalUrl" className="text-label">
                    {intl.formatMessage(messages.externalUrl)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.externalUrlHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        id="externalUrl"
                        name="externalUrl"
                        type="text"
                        inputMode="url"
                        autoComplete="off"
                        data-form-type="other"
                        data-1pignore="true"
                        data-lpignore="true"
                        data-bwignore="true"
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setIsValidated(false);
                          setFieldValue('externalUrl', e.target.value);
                        }}
                      />
                    </div>
                    {errors.externalUrl &&
                      touched.externalUrl &&
                      typeof errors.externalUrl === 'string' && (
                        <div className="error">{errors.externalUrl}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="syncEnabled" className="checkbox-label">
                    {intl.formatMessage(messages.syncEnabled)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.syncEnabledHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <Field
                      type="checkbox"
                      id="syncEnabled"
                      name="syncEnabled"
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setIsValidated(false);
                        setFieldValue('syncEnabled', e.target.checked);
                      }}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="activeProfileId" className="text-label">
                    {intl.formatMessage(messages.qualityprofile)}
                    <span className="label-required">*</span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        as="select"
                        id="activeProfileId"
                        name="activeProfileId"
                        disabled={!isValidated}
                        value={values.activeProfileId}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                          setFieldValue('activeProfileId', e.target.value);
                        }}
                      >
                        {!isValidated && (
                          <option value="">
                            {intl.formatMessage(
                              messages.testFirstQualityProfiles
                            )}
                          </option>
                        )}
                        {isValidated && testResponse.profiles.length === 0 && (
                          <option value="">
                            {intl.formatMessage(messages.loadingprofiles)}
                          </option>
                        )}
                        {testResponse.profiles.map((profile) => (
                          <option
                            key={`profile-${profile.id}`}
                            value={profile.id}
                          >
                            {profile.name}
                          </option>
                        ))}
                      </Field>
                    </div>
                    {errors.activeProfileId &&
                      touched.activeProfileId &&
                      typeof errors.activeProfileId === 'string' && (
                        <div className="error">{errors.activeProfileId}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label
                    htmlFor="activeMetadataProfileId"
                    className="text-label"
                  >
                    {intl.formatMessage(messages.metadataprofile)}
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        as="select"
                        id="activeMetadataProfileId"
                        name="activeMetadataProfileId"
                        disabled={!isValidated}
                        value={values.activeMetadataProfileId}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                          setFieldValue(
                            'activeMetadataProfileId',
                            e.target.value
                          );
                        }}
                      >
                        {!isValidated && (
                          <option value="">
                            {intl.formatMessage(
                              messages.testFirstMetadataProfiles
                            )}
                          </option>
                        )}
                        {isValidated &&
                          (testResponse.metadataProfiles ?? []).length ===
                            0 && (
                            <option value="">
                              {intl.formatMessage(
                                messages.loadingmetadataprofiles
                              )}
                            </option>
                          )}
                        {(testResponse.metadataProfiles ?? []).map(
                          (profile) => (
                            <option
                              key={`metadata-profile-${profile.id}`}
                              value={profile.id}
                            >
                              {profile.name}
                            </option>
                          )
                        )}
                      </Field>
                    </div>
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="rootFolder" className="text-label">
                    {intl.formatMessage(messages.rootfolder)}
                    <span className="label-required">*</span>
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        as="select"
                        id="rootFolder"
                        name="rootFolder"
                        disabled={!isValidated}
                        value={values.rootFolder}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                          setFieldValue('rootFolder', e.target.value);
                        }}
                      >
                        {!isValidated && (
                          <option value="">
                            {intl.formatMessage(messages.testFirstRootFolders)}
                          </option>
                        )}
                        {isValidated &&
                          testResponse.rootFolders.length === 0 && (
                            <option value="">
                              {intl.formatMessage(messages.loadingrootfolders)}
                            </option>
                          )}
                        {testResponse.rootFolders.map((folder) => (
                          <option
                            key={`rootFolder-${folder.id}`}
                            value={folder.path}
                          >
                            {folder.path}
                          </option>
                        ))}
                      </Field>
                    </div>
                    {errors.rootFolder &&
                      touched.rootFolder &&
                      typeof errors.rootFolder === 'string' && (
                        <div className="error">{errors.rootFolder}</div>
                      )}
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="tags" className="text-label">
                    {intl.formatMessage(messages.tags)}
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Select<OptionType, true>
                        name="tags"
                        isMulti
                        isDisabled={!isValidated}
                        options={testResponse.tags.map((tag) => ({
                          label: tag.label,
                          value: tag.id,
                        }))}
                        placeholder={
                          !isValidated
                            ? intl.formatMessage(messages.testFirstTags)
                            : intl.formatMessage(messages.selecttags)
                        }
                        value={values.tags
                          .map((tagId) => {
                            const foundTag = testResponse.tags.find(
                              (tag) => tag.id === tagId
                            );
                            return foundTag
                              ? { value: foundTag.id, label: foundTag.label }
                              : undefined;
                          })
                          .filter(
                            (option): option is OptionType =>
                              option !== undefined
                          )}
                        onChange={(value) => {
                          setFieldValue(
                            'tags',
                            value.map((option) => option.value)
                          );
                        }}
                        noOptionsMessage={() =>
                          intl.formatMessage(messages.notagoptions)
                        }
                        className="react-select-container"
                        classNamePrefix="react-select"
                      />
                    </div>
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="monitorNewItems" className="text-label">
                    {intl.formatMessage(messages.monitorNewItems)}
                  </label>
                  <div className="form-input-area">
                    <div className="form-input-field">
                      <Field
                        as="select"
                        id="monitorNewItems"
                        name="monitorNewItems"
                        value={values.monitorNewItems}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                          setFieldValue('monitorNewItems', e.target.value);
                        }}
                      >
                        <option value="all">
                          {intl.formatMessage(messages.monitorAll)}
                        </option>
                        <option value="new">
                          {intl.formatMessage(messages.monitorNew)}
                        </option>
                        <option value="none">
                          {intl.formatMessage(messages.monitorNone)}
                        </option>
                      </Field>
                    </div>
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="enableSearch" className="checkbox-label">
                    {intl.formatMessage(messages.enableSearch)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.enableSearchHelp)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <Field
                      type="checkbox"
                      id="enableSearch"
                      name="enableSearch"
                    />
                  </div>
                </div>
                <div className="form-row">
                  <label htmlFor="tagRequests" className="checkbox-label">
                    {intl.formatMessage(messages.tagRequests)}
                    <span className="label-tip">
                      {intl.formatMessage(messages.tagRequestsInfo)}
                    </span>
                  </label>
                  <div className="form-input-area">
                    <Field
                      type="checkbox"
                      id="tagRequests"
                      name="tagRequests"
                    />
                  </div>
                </div>
              </div>
            </Modal>
          );
        }}
      </Formik>
    </Transition>
  );
};

export default LidarrModal;
