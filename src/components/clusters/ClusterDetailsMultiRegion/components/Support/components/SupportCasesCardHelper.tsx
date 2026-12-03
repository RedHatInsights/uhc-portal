import supportLinks from '~/common/supportLinks.mjs';
import { isRestrictedEnv, SUPPORT_CASE_URL } from '~/restrictedEnv';

const OCM_PRODUCT_NAME = 'Red Hat OpenShift Cluster Manager';

const productMap: { [index: string]: string } = {
  OSD: 'OpenShift Dedicated',
  ROSA: 'Red Hat OpenShift Service on AWS',
  'ROSA-HyperShift': 'Red Hat OpenShift Service on AWS',
  ARO: 'OpenShift Managed (Azure)',
  OCP: 'OpenShift Container Platform',
  'OCP-AssistedInstall': 'OpenShift Container Platform',
};

const getProductNamesForSupportCaseList = (product?: string): string[] => {
  if (!product) {
    return [];
  }

  const productName = productMap[product];
  if (!productName) {
    return [];
  }

  // Managed clusters often have cases filed under OCM as well as the cluster product.
  if (product === 'ROSA' || product === 'ROSA-HyperShift' || product === 'OSD') {
    return [productName, OCM_PRODUCT_NAME];
  }

  return [productName];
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
