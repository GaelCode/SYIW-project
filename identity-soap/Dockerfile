FROM tomcat:9-jdk17 AS build
WORKDIR /app

ENV AXIS2_VERSION=1.7.9 AXIS2_INSTALL_DIR=/usr/local/axis2

RUN mkdir ${AXIS2_INSTALL_DIR} && \
    cd ${AXIS2_INSTALL_DIR} && \
    wget http://www-eu.apache.org/dist/axis/axis2/java/core/${AXIS2_VERSION}/axis2-${AXIS2_VERSION}-war.zip && \
    unzip axis2-${AXIS2_VERSION}-war.zip && \
    unzip axis2.war && \
    rm -rf axis2-${AXIS2_VERSION}-war.zip *.txt

# Copier l'WAR déployé dans webapps de Tomcat
COPY --from=0 axis2.war /usr/local/tomcat/webapps/

EXPOSE 8081