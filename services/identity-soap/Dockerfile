FROM tomcat:9-jdk17 AS build
WORKDIR /app

ENV AXIS2_VERSION=1.7.9 AXIS2_INSTALL_DIR=/usr/local/axis2

RUN apt-get update && apt-get install -y --no-install-recommends wget unzip && rm -rf /var/lib/apt/lists/*
RUN mkdir ${AXIS2_INSTALL_DIR} && \
    cd ${AXIS2_INSTALL_DIR} && \
    wget -q https://downloads.apache.org/axis/axis2/java/core/${AXIS2_VERSION}/axis2-${AXIS2_VERSION}-war.zip && \
    unzip axis2-${AXIS2_VERSION}-war.zip && \
    unzip axis2.war && \
    rm -rf axis2-${AXIS2_VERSION}-war.zip *.txt

# Copier l'WAR déployé dans webapps de Tomcat
RUN cp /usr/local/axis2/axis2.war /usr/local/tomcat/webapps/

EXPOSE 8080