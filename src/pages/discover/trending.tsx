import type { GetServerSideProps, NextPage } from 'next';

const TrendingPage: NextPage = () => null;

export const getServerSideProps: GetServerSideProps = async () => {
  return {
    redirect: {
      destination: '/discover',
      permanent: false,
    },
  };
};

export default TrendingPage;
