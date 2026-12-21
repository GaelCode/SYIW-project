FROM tomcat:9-jdk17 AS build
WORKDIR /app

ENV AXIS2_VERSION=1.7.9 AXIS2_INSTALL_DIR=/usr/local/axis2

RUN apt-get update && apt-get install -y --no-install-recommends wget unzip && rm -rf /var/lib/apt/lists/*
RUN mkdir -p ${AXIS2_INSTALL_DIR} && \
    cd ${AXIS2_INSTALL_DIR} && \
    wget -q https://archive.apache.org/dist/axis/axis2/java/core/${AXIS2_VERSION}/axis2-${AXIS2_VERSION}-war.zip && \
    unzip -q axis2-${AXIS2_VERSION}-war.zip && \
    mkdir -p /usr/local/tomcat/webapps/axis2 && \
    unzip -q axis2.war -d /usr/local/tomcat/webapps/axis2 && \
    rm -f axis2-${AXIS2_VERSION}-war.zip

# L'artefact métier doit être fourni dans le context de build.
RUN mkdir -p /usr/local/tomcat/webapps/axis2/WEB-INF/services
COPY identity-service.aar /usr/local/tomcat/webapps/axis2/WEB-INF/services/identity-service.aar

EXPOSE 8080
