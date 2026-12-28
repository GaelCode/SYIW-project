/**
 * IdentityServiceSkeleton.java
 *
 * This file was auto-generated from WSDL
 * by the Apache Axis2 version: 1.7.9  Built on : Nov 16, 2018 (12:05:37 GMT)
 */
package fr.syiw.identity;

/**
 *  IdentityServiceSkeleton java skeleton for the axisService
 */
public class IdentityServiceSkeleton {
    /**
     * Auto generated method signature
     *
     * @param verifyIdentity
     * @return verifyIdentityResponse
     */
    public identity.syiw.VerifyIdentityResponse verifyIdentity(
        identity.syiw.VerifyIdentity verifyIdentity) {
        String customerId = verifyIdentity.getCustomerId();
        String firstName = verifyIdentity.getFirstName();
        String lastName = verifyIdentity.getLastName();

        boolean isHaddock = "1".equals(customerId) && "Capitaine".equals(firstName) && "Haddock".equals(lastName);
        boolean isAlice = "1001".equals(customerId) && "Alice".equals(firstName) && "Martin".equals(lastName);

        identity.syiw.VerifyIdentityResponse response = new identity.syiw.VerifyIdentityResponse();
        response.setVerified(isHaddock || isAlice);
        return response;
    }
}
