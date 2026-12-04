import supportLinks from '~/common/supportLinks.mjs';
import { isRestrictedEnv, SUPPORT_CASE_URL } from '~/restrictedEnv';

const OCM_PRODUCT_NAME = 'Red Hat OpenShift Cluster Manager';
const ROSA_PRODUCT_NAME = 'Red Hat OpenShift Service on AWS';
const ROSA_HCP_PRODUCT_NAME = 'Red Hat OpenShift Service on AWS Hosted Control Planes';
const ARO_PRODUCT_NAME = 'Azure Red Hat OpenShift';
const ARO_LEGACY_PRODUCT_NAME = 'OpenShift Managed (Azure)';

const productMap: { [index: string]: string } = {
  OSD: 'OpenShift Dedicated',
  ROSA: ROSA_PRODUCT_NAME,
  'ROSA-HyperShift': ROSA_HCP_PRODUCT_NAME,
  ARO: ARO_LEGACY_PRODUCT_NAME,
  OCP: 'OpenShift Container Platform',
  'OCP-AssistedInstall': 'OpenShift Container Platform',
};

const productListFilters: { [index: string]: string[] } = {
  OSD: ['OpenShift Dedicated', OCM_PRODUCT_NAME],
  ROSA: [ROSA_PRODUCT_NAME, OCM_PRODUCT_NAME],
  'ROSA-HyperShift': [ROSA_PRODUCT_NAME, ROSA_HCP_PRODUCT_NAME, OCM_PRODUCT_NAME],
  ARO: [ARO_PRODUCT_NAME, ARO_LEGACY_PRODUCT_NAME],
  OCP: ['OpenShift Container Platform'],
  'OCP-AssistedInstall': ['OpenShift Container Platform'],
};

const getProductNamesForSupportCaseList = (product?: string): string[] => {
  if (!product) {
    return [];
  }

  return productListFilters[product] ?? [];
};

const getSupportCaseURL = (product?: string, version?: string, clusterUUID?: string) => {
  if (isRestrictedEnv()) {
    return SUPPORT_CASE_URL;
  }

  const productName = product ? productMap[product] : '';

  return `${supportLinks.SUPPORT_CASE_NEW_WITH_ISSUE}?clusterId=${clusterUUID}&caseCreate=true&product=${encodeURIComponent(
    productName,
  )}&version=${product !== 'OCP' ? encodeURIComponent(productName) : version}`;
};

const getViewSupportCasesURL = (product?: string) => {
  if (isRestrictedEnv()) {
    return SUPPORT_CASE_URL;
  }

  const productNames = getProductNamesForSupportCaseList(product);
  if (productNames.length === 0) {
    return `${supportLinks.SUPPORT_CASE_LIST}?searchType=basic`;
  }

  const productClauses = productNames
    .map((productName) => `( productName: "${productName}" )`)
    .join('  OR  ');
  const query = `( ${productClauses} ) orderBy lastModifiedDate desc`;

  return `${supportLinks.SUPPORT_CASE_LIST}?query=${encodeURIComponent(query)}&searchType=basic`;
};

export { getSupportCaseURL, getViewSupportCasesURL };
