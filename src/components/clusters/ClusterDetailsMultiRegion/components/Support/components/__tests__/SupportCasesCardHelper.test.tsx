import { isRestrictedEnv } from '~/restrictedEnv';

import { getSupportCaseURL, getViewSupportCasesURL } from '../SupportCasesCardHelper';

jest.mock('~/restrictedEnv', () => ({
  isRestrictedEnv: jest.fn(),
  SUPPORT_CASE_URL: 'SUPPORT_CASE_URL_VALUE',
}));

const isRestrictedEnvMock = isRestrictedEnv as jest.Mock;

describe('getSupportCaseURL', () => {
  it('returns correct URL for non-restricted environment', () => {
    isRestrictedEnvMock.mockReturnValue(false);
    const product = 'OSD';
    const version = 'v1.0';
    const clusterUUID = '12345';
    const expectedURL =
      'https://access.redhat.com/support/cases/#/case/new/open-case/describe-issue?clusterId=12345&caseCreate=true&product=OpenShift%20Dedicated&version=OpenShift%20Dedicated';
    expect(getSupportCaseURL(product, version, clusterUUID)).toBe(expectedURL);
  });

  it('returns correct URL for non-restricted environment and non-existing product', () => {
    isRestrictedEnvMock.mockReturnValue(false);
    const product = 'whatever';
    const version = 'v1.0';
    const clusterUUID = '12345';
    const expectedURL =
      'https://access.redhat.com/support/cases/#/case/new/open-case/describe-issue?clusterId=12345&caseCreate=true&product=undefined&version=undefined';
    expect(getSupportCaseURL(product, version, clusterUUID)).toBe(expectedURL);
  });

  it('returns SUPPORT_CASE_URL for restricted environment', () => {
    isRestrictedEnvMock.mockReturnValue(true);
    expect(getSupportCaseURL('OSD', 'v1.0', '12345')).toBe('SUPPORT_CASE_URL_VALUE');
  });
});

describe('getViewSupportCasesURL', () => {
  it('returns a ROSA product-filtered list URL including OCM', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "Red Hat OpenShift Service on AWS" )  OR  ( productName: "Red Hat OpenShift Cluster Manager" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('ROSA')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns a ROSA Hosted product-filtered list URL including classic ROSA, HCP, and OCM', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "Red Hat OpenShift Service on AWS" )  OR  ( productName: "Red Hat OpenShift Service on AWS Hosted Control Planes" )  OR  ( productName: "Red Hat OpenShift Cluster Manager" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('ROSA-HyperShift')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns an ARO product-filtered list URL including both ARO product names', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "Azure Red Hat OpenShift" )  OR  ( productName: "OpenShift Managed (Azure)" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('ARO')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns an OSD product-filtered list URL including OCM', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "OpenShift Dedicated" )  OR  ( productName: "Red Hat OpenShift Cluster Manager" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('OSD')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns an OCP product-filtered list URL without OCM', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "OpenShift Container Platform" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('OCP')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns an OCP product-filtered list URL for assisted-install clusters', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    const expectedQuery = encodeURIComponent(
      '( ( productName: "OpenShift Container Platform" ) ) orderBy lastModifiedDate desc',
    );
    expect(getViewSupportCasesURL('OCP-AssistedInstall')).toBe(
      `https://access.redhat.com/support/cases/#/case/list?query=${expectedQuery}&searchType=basic`,
    );
  });

  it('returns an unfiltered list URL when product is unknown', () => {
    isRestrictedEnvMock.mockReturnValue(false);

    expect(getViewSupportCasesURL('whatever')).toBe(
      'https://access.redhat.com/support/cases/#/case/list?searchType=basic',
    );
  });

  it('returns SUPPORT_CASE_URL for restricted environment', () => {
    isRestrictedEnvMock.mockReturnValue(true);
    expect(getViewSupportCasesURL('ROSA')).toBe('SUPPORT_CASE_URL_VALUE');
  });
});
